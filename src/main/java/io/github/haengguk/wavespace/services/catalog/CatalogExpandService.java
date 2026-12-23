package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.CandidateRejectReason;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigPoolRepository;
import io.github.haengguk.wavespace.repositories.DigPoolRepository.UncollectedArtist;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.ArtistCandidateWriter.Accepted;
import io.github.haengguk.wavespace.services.catalog.ArtistTrackLookup.Found;
import io.github.haengguk.wavespace.services.catalog.ArtistTrackLookup.TopTracks;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;

// 새벽 곡 풀 확장. 이름만 있는 팀 찾기 → 빈 유사 연결 채우기 → 후보 모으기 → 대표곡·레이블 → 유사 연결 순서이고
// 단계끼리는 서로의 실패와 관계없이 진행.
// 남은 일은 후보의 대기 상태와 빈 확인 시각으로 남아 다음 실행이 이어 감
@Slf4j
@Service
public class CatalogExpandService {

    static final Duration TOO_FEW_SONGS_RECHECK = Duration.ofDays(90);
    // 조회 응답에서 이만큼 연속으로 빠진 후보는 없는 아티스트로 봄
    static final int MAX_MISSES = 3;
    // 한 명의 실패로 나머지를 버리지 않되, 서비스가 멈췄을 때 100명을 다 부르지 않도록 하는 연속 실패 상한
    static final int MAX_SIMILAR_FAILURES = 3;

    // left로 끝나는 수는 이번에 하려다 남긴 대상. full이면 모은 아티스트가 상한에 이르러 후보와 대표곡을 건너뜀.
    // interrupted는 조회 실패, timeLimited는 시간 상한으로 남은 일이 있음
    public record ExpandResult(int linksFilled, int feedsRead, int candidatesAdded, int artistsChecked,
            int artistsFound, int domesticFound, int tracks, int rejected, int similarChecked, int feedsLeft,
            int artistsLeft, int similarLeft, boolean full, boolean timeLimited, boolean interrupted,
            String skipReason) {

        static ExpandResult skipped(String reason) {
            return new ExpandResult(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, false, false, false, reason);
        }
    }

    // 조회 도중 실패해도 그때까지 저장한 수를 남기기 위한 집계
    private static final class Tally {
        private int linksFilled;
        private int feedsRead;
        private int feedsLeft;
        private int candidatesAdded;
        private int artistsPlanned;
        private int artistsChecked;
        private int artistsFound;
        private int domesticFound;
        private int tracks;
        private int rejected;
        private int similarPlanned;
        private int similarChecked;
        private boolean full;
        private boolean interrupted;
    }

    private final SimilarNameResolver nameResolver;
    private final ArtistCandidateCollector candidateCollector;
    private final MissingArtistFinder missingArtistFinder;
    private final ArtistCandidateRepository candidateRepository;
    private final ArtistCandidateWriter candidateWriter;
    private final CandidateScreening screening;
    private final ArtistTrackLookup trackLookup;
    private final ArtistDigTrackWriter trackWriter;
    private final ArtistLabelCollector labelCollector;
    private final ArtistSimilarSyncService similarSync;
    private final ArtistRepository artistRepository;
    private final DigPoolRepository poolRepository;
    private final DigCandidateRepository digCandidateRepository;
    private final DigSessionProperties digProperties;
    private final CatalogExpandProperties properties;
    private final Clock clock;
    private final AtomicBoolean running = new AtomicBoolean(false);

    public CatalogExpandService(SimilarNameResolver nameResolver, ArtistCandidateCollector candidateCollector,
            MissingArtistFinder missingArtistFinder, ArtistCandidateRepository candidateRepository,
            ArtistCandidateWriter candidateWriter, CandidateScreening screening, ArtistTrackLookup trackLookup,
            ArtistDigTrackWriter trackWriter, ArtistLabelCollector labelCollector, ArtistSimilarSyncService similarSync,
            ArtistRepository artistRepository, DigPoolRepository poolRepository,
            DigCandidateRepository digCandidateRepository, DigSessionProperties digProperties,
            CatalogExpandProperties properties, Clock clock) {
        this.nameResolver = nameResolver;
        this.candidateCollector = candidateCollector;
        this.missingArtistFinder = missingArtistFinder;
        this.candidateRepository = candidateRepository;
        this.candidateWriter = candidateWriter;
        this.screening = screening;
        this.trackLookup = trackLookup;
        this.trackWriter = trackWriter;
        this.labelCollector = labelCollector;
        this.similarSync = similarSync;
        this.artistRepository = artistRepository;
        this.poolRepository = poolRepository;
        this.digCandidateRepository = digCandidateRepository;
        this.digProperties = digProperties;
        this.properties = properties;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.NEVER)
    public ExpandResult expand() {
        if (ExpandDeadline.isQuiet(now(), properties.stopAt())) {
            return ExpandResult.skipped("%s~%s에는 DB 백업과 겹치지 않도록 시작하지 않음".formatted(properties.stopAt(),
                    properties.stopAt().plus(ExpandDeadline.QUIET_PERIOD)));
        }
        if (!running.compareAndSet(false, true)) {
            log.warn("곡 풀 확장이 이미 실행 중이어서 건너뜁니다.");
            return ExpandResult.skipped(CatalogSyncService.ALREADY_RUNNING);
        }
        try {
            return expandUntil(new ExpandDeadline(clock, properties.stopAt(), properties.maxDuration()));
        } finally {
            running.set(false);
        }
    }

    private ExpandResult expandUntil(ExpandDeadline deadline) {
        Tally tally = new Tally();
        // 등록된 아티스트의 MBID를 채우는 일은 곡을 늘리지 않으므로 모은 아티스트가 상한에 이르러도 진행
        stage("이름만 있는 팀 찾기", tally, () -> resolveNames(deadline, tally));
        stage("빈 유사 연결 채우기", tally, () -> tally.linksFilled = poolRepository.fillSimilarLinks());
        stage("하위 장르 보충", tally, trackWriter::fillSongSubgenres);
        stage("새 아티스트 수집", tally, () -> collectArtists(deadline, tally));
        stage("유사 연결", tally, () -> linkSimilars(deadline, tally));

        int artistsLeft = tally.artistsPlanned - tally.artistsChecked;
        int similarLeft = tally.similarPlanned - tally.similarChecked;
        boolean timeLimited = deadline.reached() && tally.feedsLeft + artistsLeft + similarLeft > 0;
        ExpandResult result = new ExpandResult(tally.linksFilled, tally.feedsRead, tally.candidatesAdded,
                tally.artistsChecked, tally.artistsFound, tally.domesticFound, tally.tracks, tally.rejected,
                tally.similarChecked, tally.feedsLeft, artistsLeft, similarLeft, tally.full, timeLimited,
                tally.interrupted, null);
        log.info("곡 풀 확장 완료: {}", result);
        return result;
    }

    // 한 단계의 실패로 남은 단계와 그때까지의 집계를 버리지 않음
    private static void stage(String name, Tally tally, Runnable work) {
        try {
            work.run();
        } catch (RuntimeException e) {
            // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록
            log.warn("곡 풀 확장의 {} 실패, 남은 일은 다음 실행에서 봅니다: {}", name, e.getClass().getSimpleName());
            tally.interrupted = true;
        }
    }

    private void resolveNames(ExpandDeadline deadline, Tally tally) {
        SimilarNameResolver.Result names = nameResolver.resolve(deadline);
        tally.candidatesAdded += names.added();
        tally.interrupted |= names.interrupted();
    }

    private void collectArtists(ExpandDeadline deadline, Tally tally) {
        int room = (int) Math.max(0, properties.maxArtists() - poolRepository.countCollectedArtists());
        if (room == 0) {
            tally.full = true;
            return;
        }
        stage("후보 수집", tally, () -> collectCandidates(deadline, tally));
        stage("대표곡 수집", tally,
                () -> collectTracks(targets(Math.min(properties.artistsPerRun(), room)), deadline, tally));
    }

    private void collectCandidates(ExpandDeadline deadline, Tally tally) {
        ArtistCandidateCollector.Result candidates = candidateCollector.collect(deadline);
        tally.feedsRead = candidates.feedsRead();
        tally.feedsLeft = candidates.feedsLeft();
        tally.candidatesAdded += candidates.added();
        tally.interrupted |= candidates.interrupted();
    }

    // 직접 고른 명단, 비슷한 아티스트 목록에 이름만 있는 팀, 우선 장르 후보, 늘릴 장르 후보 순서.
    // 모두 아직 조회한 적 없는 팀이고 국내·해외 몫에 들지 않음. 나머지 자리는 몫을 나눠 고름
    private List<ExpandTarget> targets(int limit) {
        if (limit <= 0) {
            return List.of();
        }
        Map<Long, ExpandTarget> chosen = new LinkedHashMap<>();
        takeTurns(List.of(missingArtistFinder.picked()), chosen, limit);
        takeTurns(missingArtistFinder.unlinkedByGenre(), chosen, limit);
        takeTurns(List.of(untried(List.of(ArtistCandidateCollector.PRIORITY_SUBGENRE.getId()), limit, chosen)), chosen,
                limit);
        takeTurns(properties.boostedGenres().stream()
                .map(genre -> untried(subgenreIds(genre), limit, chosen))
                .toList(), chosen, limit);
        List<ExpandTarget> targets = new ArrayList<>(chosen.values());
        targets.addAll(sharedTargets(limit - targets.size(), chosen.keySet()));
        return targets;
    }

    // 이미 고른 후보를 건너뛰어도 모자라지 않을 만큼 읽음
    private List<ExpandTarget> untried(List<Integer> subgenreIds, int limit, Map<Long, ExpandTarget> chosen) {
        return candidateRepository.findUntriedBySubgenres(subgenreIds, limit + chosen.size()).stream()
                .map(ExpandTarget::of)
                .toList();
    }

    // 뒤쪽 줄이 상한에 걸려 통째로 빠지지 않도록 줄마다 한 명씩 번갈아 고름.
    // 먼저 떨어진 줄의 자리는 남은 줄이 채움
    private static void takeTurns(List<List<ExpandTarget>> lanes, Map<Long, ExpandTarget> chosen, int limit) {
        List<Iterator<ExpandTarget>> queues = lanes.stream().map(List::iterator)
                .collect(Collectors.toCollection(ArrayList::new));
        while (chosen.size() < limit && !queues.isEmpty()) {
            for (Iterator<ExpandTarget> queue : List.copyOf(queues)) {
                if (chosen.size() < limit && !addNext(queue, chosen)) {
                    queues.remove(queue);
                }
            }
        }
    }

    private static boolean addNext(Iterator<ExpandTarget> queue, Map<Long, ExpandTarget> chosen) {
        while (queue.hasNext()) {
            ExpandTarget target = queue.next();
            if (chosen.putIfAbsent(target.itunesArtistId(), target) == null) {
                return true;
            }
        }
        return false;
    }

    // 한국 장르는 국내 몫으로 따로 모으므로 제외
    private static List<Integer> subgenreIds(PreferredGenre genre) {
        return Arrays.stream(AppleSubgenre.values())
                .filter(subgenre -> subgenre.getPreferredGenre() == genre && !subgenre.isKorean())
                .map(AppleSubgenre::getId)
                .toList();
    }

    // 등록됐지만 대표곡을 모은 적 없는 아티스트가 먼저, 그다음 오래 기다린 후보.
    // 국내와 해외의 몫을 나눠 고르고 한쪽이 모자라면 다른 쪽이 채움
    private List<ExpandTarget> sharedTargets(int limit, Set<Long> chosen) {
        if (limit <= 0) {
            return List.of();
        }
        List<UncollectedArtist> registered = poolRepository.findUncollectedArtists(
                ArtistCandidateCollector.PRIORITY_SUBGENRE.getId());
        Set<Long> domesticIds = digCandidateRepository.findDomesticItunesArtistIds(
                registered.stream().map(UncollectedArtist::itunesArtistId).toList(),
                digProperties.domesticLabels().stream().map(ArtistNames::normalize)
                        .filter(name -> !name.isEmpty())
                        .collect(Collectors.toSet()));
        List<ExpandTarget> domestic = new ArrayList<>();
        List<ExpandTarget> overseas = new ArrayList<>();
        for (UncollectedArtist artist : registered) {
            if (chosen.contains(artist.itunesArtistId())) {
                continue;
            }
            boolean korean = domesticIds.contains(artist.itunesArtistId());
            (korean ? domestic : overseas).add(new ExpandTarget(artist.itunesArtistId(), korean, artist.id(), null));
        }
        domestic.addAll(candidates(true, limit, chosen));
        overseas.addAll(candidates(false, limit, chosen));

        long quota = Math.round((double) properties.domesticPerRun() * limit / properties.artistsPerRun());
        int overseasCount = (int) Math.min(limit - Math.min(quota, domestic.size()), overseas.size());
        int domesticCount = Math.min(limit - overseasCount, domestic.size());
        return spread(domestic.subList(0, domesticCount), overseas.subList(0, overseasCount));
    }

    // 이미 고른 후보를 빼고도 limit명이 되도록 그만큼 더 읽음
    private List<ExpandTarget> candidates(boolean domestic, int limit, Set<Long> chosen) {
        return candidateRepository.findDue(domestic, now().minus(TOO_FEW_SONGS_RECHECK),
                        screening.allowedArtistIds(), limit + chosen.size()).stream()
                .filter(candidate -> !chosen.contains(candidate.itunesArtistId()))
                .limit(limit)
                .map(ExpandTarget::of)
                .toList();
    }

    // 도중에 멈춰도 국내 비율이 유지되도록 두 목록을 길이에 맞춰 고르게 섞음. 각 목록의 순서는 유지
    static <T> List<T> spread(List<T> first, List<T> second) {
        List<T> merged = new ArrayList<>(first.size() + second.size());
        int a = 0;
        int b = 0;
        while (a < first.size() || b < second.size()) {
            boolean takeFirst = b >= second.size()
                    || (a < first.size() && (long) a * second.size() <= (long) b * first.size());
            merged.add(takeFirst ? first.get(a++) : second.get(b++));
        }
        return merged;
    }

    // 10명씩 대표곡을 모으고 이어서 레이블을 읽음. 레이블까지 못 간 아티스트는 새벽 디깅 수집이 보충
    private void collectTracks(List<ExpandTarget> targets, ExpandDeadline deadline, Tally tally) {
        tally.artistsPlanned = targets.size();
        ItunesPace pace = ItunesPace.until(deadline);
        for (int from = 0; from < targets.size() && deadline.getAsBoolean();
                from += ItunesClient.ARTIST_LOOKUP_BATCH_SIZE) {
            List<ExpandTarget> batch = targets.subList(from,
                    Math.min(from + ItunesClient.ARTIST_LOOKUP_BATCH_SIZE, targets.size()));
            TopTracks tracks = topTracks(batch, pace);
            List<Long> collected = new ArrayList<>();
            for (ExpandTarget target : batch) {
                try {
                    save(target, tracks, tally).ifPresent(collected::add);
                } catch (DataAccessException e) {
                    // 한 명의 저장 실패로 나머지를 버리지 않음. 그 아티스트는 그대로 남아 다음 실행에서 다시 봄
                    log.warn("곡 풀 확장 저장 실패, 다음 아티스트로 넘어갑니다: {}", e.getClass().getSimpleName());
                }
            }
            labelCollector.collect(artistRepository.findAllById(collected), pace);
        }
    }

    // 호출 제한이나 장애일 수 있어 한 묶음이 실패하면 이번 실행의 대표곡 수집은 멈춤.
    // 같은 묶음만 계속 실패해도 다음 실행이 그 자리에서 멈추지 않도록 실패한 묶음은 맨 뒤로
    private TopTracks topTracks(List<ExpandTarget> batch, ItunesPace pace) {
        try {
            return trackLookup.topTracks(batch.stream().map(ExpandTarget::itunesArtistId).toList(), pace);
        } catch (RuntimeException e) {
            LocalDateTime failedAt = now();
            for (ExpandTarget target : batch) {
                if (target.candidate() == null) {
                    trackWriter.postponeFailed(target.artistId(), failedAt);
                } else {
                    candidateRepository.postpone(target.candidate().id(), failedAt);
                }
            }
            throw e;
        }
    }

    // 반환값은 대표곡이 생긴 아티스트의 ID. 확인을 마치지 못한 대상은 건드리지 않음
    private Optional<Long> save(ExpandTarget target, TopTracks tracks, Tally tally) {
        LocalDateTime checkedAt = now();
        Found found = tracks.found().get(target.itunesArtistId());
        if (found == null) {
            if (tracks.missing().contains(target.itunesArtistId())) {
                if (target.candidate() == null) {
                    trackWriter.postpone(target.artistId(), checkedAt);
                } else {
                    candidateRepository.recordMiss(target.candidate().id(), MAX_MISSES, checkedAt);
                }
                tally.artistsChecked++;
            }
            return Optional.empty();
        }
        List<ItunesResultDto> songs = CandidateScreening.withoutBackingTracks(found.songs());
        Long artistId;
        int saved;
        if (target.candidate() == null) {
            // 이미 등록된 아티스트는 거르지 않으므로 반주뿐이면 반주라도 남김
            artistId = target.artistId();
            saved = trackWriter.replace(artistId, toSongs(songs.isEmpty() ? found.songs() : songs), checkedAt);
        } else {
            String name = Objects.requireNonNullElse(found.artist().getArtistName(), target.candidate().name());
            Optional<CandidateRejectReason> rejected = screening.judge(target.itunesArtistId(), name,
                    found.artist().getPrimaryGenreName(), found.songs());
            if (rejected.isPresent()) {
                candidateRepository.reject(target.candidate().id(), rejected.get(), checkedAt);
                tally.artistsChecked++;
                tally.rejected++;
                return Optional.empty();
            }
            Accepted accepted = candidateWriter.accept(target.candidate(), name, toSongs(songs), checkedAt);
            artistId = accepted.artistId();
            saved = accepted.tracks();
        }
        tally.artistsChecked++;
        if (saved == 0) {
            return Optional.empty();
        }
        tally.artistsFound++;
        tally.domesticFound += target.domestic() ? 1 : 0;
        tally.tracks += saved;
        return Optional.of(artistId);
    }

    private static List<Song> toSongs(List<ItunesResultDto> songs) {
        return songs.stream().map(ItunesResultDto::toSong).toList();
    }

    private void linkSimilars(ExpandDeadline deadline, Tally tally) {
        if (!similarSync.canCollect()) {
            return;
        }
        List<Long> artistIds = poolRepository.findArtistIdsWithoutSimilars(properties.similarPerRun());
        tally.similarPlanned = artistIds.size();
        int failures = 0;
        for (Long artistId : artistIds) {
            if (failures >= MAX_SIMILAR_FAILURES || !deadline.getAsBoolean()) {
                break;
            }
            if (similarSync.syncKnownLinks(artistId)) {
                tally.similarChecked++;
                failures = 0;
            } else {
                tally.interrupted = true;
                failures++;
            }
        }
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }
}
