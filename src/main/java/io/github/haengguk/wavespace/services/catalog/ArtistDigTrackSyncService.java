package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.DigPoolProperties;
import io.github.haengguk.wavespace.dto.ArtistSeed;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistDigTrack;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigPoolRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.SearchResultDuplicates;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BooleanSupplier;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;

// 디깅 후보로 쓸 아티스트별 대표곡(최대 10곡) 수집.
// 시드 아티스트 한 명의 수집 사슬: artists 등록 → MBID 확인(사진 수집) → 비슷한 아티스트 연결 → 시드와 연결된 아티스트의 대표곡.
// 앞 단계가 끝나지 않은 시드는 다음 실행에서 이어 감. 외부 호출은 트랜잭션 밖이고 결과는 아티스트마다 짧은 트랜잭션으로 저장
@Slf4j
@Service
public class ArtistDigTrackSyncService {

    // 4.0점 이상(반 단위 정수)
    public static final int SEED_MIN_RATING_HALF = 8;
    // KR 스토어 응답은 인기순이 아니라 리믹스가 앞에 옴. 기본 스토어에 곡이 없는 아티스트만 보완
    private static final String FALLBACK_STORE = "KR";
    private static final String TRACK_WRAPPER = "track";
    private static final String COLLECTION_WRAPPER = "collection";

    // interrupted: iTunes·장르 피드 조회 실패로 남은 일을 다음 실행으로 넘김. skipReason이 있으면 실행하지 않음
    public record SyncResult(int seeds, int registered, int mediaChecked, int similarChecked, int artistsChecked,
            int artistsFound, int tracks, int genresUpdated, int genreTracks, boolean interrupted, String skipReason) {

        static SyncResult skipped(String reason) {
            return new SyncResult(0, 0, 0, 0, 0, 0, 0, 0, 0, false, reason);
        }
    }

    // 조회 도중 실패해도 그때까지 저장한 수를 남기기 위한 집계
    private static final class Tally {
        private int registered;
        private int mediaChecked;
        private int similarChecked;
        private int artistsChecked;
        private int artistsFound;
        private int tracks;
        private int labelsChecked;
    }

    // 수집 한 번의 진행 방식. itunesInterval은 도중에 바뀔 수 있어 호출할 때마다 물음
    private record Pace(boolean labels, Supplier<Duration> itunesInterval) {

        static final Pace FULL = new Pace(true, () -> Duration.ZERO);
    }

    private final ArtistRepository artistRepository;
    private final ArtistRegistrar registrar;
    private final DigPoolRepository poolRepository;
    private final ArtistDigTrackWriter writer;
    private final ItunesClient itunesClient;
    private final ThrottledCaller itunesCaller;
    private final ArtistImageSyncService imageSync;
    private final ArtistSimilarSyncService similarSync;
    private final GenreTopSyncService genreTopSync;
    private final DigPoolProperties properties;
    private final AtomicBoolean running = new AtomicBoolean(false);

    public ArtistDigTrackSyncService(ArtistRepository artistRepository, ArtistRegistrar registrar,
            DigPoolRepository poolRepository, ArtistDigTrackWriter writer, ItunesClient itunesClient,
            @Qualifier(CatalogConfig.ITUNES_BATCH_CALLER) ThrottledCaller itunesCaller,
            ArtistImageSyncService imageSync, ArtistSimilarSyncService similarSync, GenreTopSyncService genreTopSync,
            DigPoolProperties properties) {
        this.artistRepository = artistRepository;
        this.registrar = registrar;
        this.poolRepository = poolRepository;
        this.writer = writer;
        this.itunesClient = itunesClient;
        this.itunesCaller = itunesCaller;
        this.imageSync = imageSync;
        this.similarSync = similarSync;
        this.genreTopSync = genreTopSync;
        this.properties = properties;
    }

    public boolean needsCollection(Artist artist, LocalDateTime now) {
        LocalDateTime checkedAt = artist.getDigCheckedAt();
        return switch (artist.getDigStatus()) {
            case PENDING -> true;
            case FOUND -> checkedAt == null || checkedAt.isBefore(now.minus(properties.foundRecheck()));
            case NONE -> checkedAt == null || checkedAt.isBefore(now.minus(properties.noneRecheck()));
        };
    }

    // 새벽 배치. 최근 시드의 수집 사슬을 보강한 뒤 시드와 연결된 아티스트의 대표곡을 상한까지 수집하고
    // 마지막에 장르 인기곡을 갱신. 두 단계는 서로의 실패와 관계없이 진행.
    // iTunes 조회가 실패하면 남은 아티스트를 다음 실행으로 넘기고, 그때까지 저장한 결과는 유지
    @Transactional(propagation = Propagation.NEVER)
    public SyncResult syncPool() {
        if (!running.compareAndSet(false, true)) {
            log.warn("디깅 대표곡 수집이 이미 실행 중이어서 건너뜁니다.");
            return SyncResult.skipped(CatalogSyncService.ALREADY_RUNNING);
        }
        Tally tally = new Tally();
        int seedCount = 0;
        boolean interrupted = false;
        GenreTopSyncService.SyncResult genres = GenreTopSyncService.SyncResult.DISABLED;
        try {
            try {
                LocalDateTime now = LocalDateTime.now();
                List<ArtistSeed> seeds = poolRepository.findSeeds(now.minusDays(properties.seedDays()),
                        SEED_MIN_RATING_HALF, properties.maxSeeds());
                seedCount = seeds.size();
                List<Long> seedIds = new ArrayList<>();
                for (ArtistSeed seed : seeds) {
                    findOrRegister(seed.itunesArtistId(), seed.name(), tally).ifPresent(artist -> {
                        seedIds.add(artist.getId());
                        prepareSeed(artist.getId(), now, tally, true, Pace.FULL);
                    });
                }
                collect(dueArtists(seedIds, now, properties.maxArtists()), tally, Pace.FULL);
                collectLabels(artistRepository.findAllById(
                        poolRepository.findArtistIdsWithoutLabels(properties.maxLabelArtists())), tally, Pace.FULL);
            } catch (RuntimeException e) {
                // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록
                log.warn("디깅 대표곡 조회 실패, 이번 실행을 접습니다: {}", e.getClass().getSimpleName());
                interrupted = true;
            }
            genres = genreTopSync.sync();
        } finally {
            running.set(false);
        }
        log.info("디깅 대표곡 수집 완료: 시드 {}명(새 등록 {}명), MBID 확인 {}명, 비슷한 아티스트 수집 {}명, 대표곡 확인 {}명 중 {}명에서 {}곡, 레이블 확인 {}명",
                seedCount, tally.registered, tally.mediaChecked, tally.similarChecked, tally.artistsChecked,
                tally.artistsFound, tally.tracks, tally.labelsChecked);
        return new SyncResult(seedCount, tally.registered, tally.mediaChecked, tally.similarChecked,
                tally.artistsChecked, tally.artistsFound, tally.tracks, genres.genresUpdated(), genres.tracks(),
                interrupted || genres.interrupted(), null);
    }

    // 사용자가 기다리는 즉시 수집(아티스트 화면에서 시작한 디깅). 자신의 대표곡은 등록만 끝나면 바로 모으고,
    // 비슷한 아티스트의 대표곡은 연결을 마친 뒤 이어서 모음. 실패는 기록만 하고 다음 요청·배치에 맡김
    @Transactional(propagation = Propagation.NEVER)
    public void collectForSeed(Long itunesArtistId, String artistName) {
        collectForSeed(itunesArtistId, artistName, List.of());
    }

    // 아티스트 시드 디깅의 대체 출처(역방향 연결·같은 레이블)로 고른 아티스트의 대표곡까지 이어서 모음
    @Transactional(propagation = Propagation.NEVER)
    public void collectForSeed(Long itunesArtistId, String artistName, Collection<Long> neighborArtistIds) {
        Tally tally = new Tally();
        Optional<Artist> seed = findOrRegister(itunesArtistId, artistName, tally);
        if (seed.isEmpty()) {
            return;
        }
        Long seedId = seed.get().getId();
        LocalDateTime now = LocalDateTime.now();
        if (needsCollection(seed.get(), now)) {
            collect(List.of(seed.get()), tally, Pace.FULL);
        } else if (seed.get().getLabelsCheckedAt() == null) {
            collectLabels(List.of(seed.get()), tally, Pace.FULL);
        }
        prepareSeed(seedId, now, tally, false, Pace.FULL);
        collect(dueArtists(List.of(seedId), now, ArtistSimilarSyncService.LINKED_TARGET), tally, Pace.FULL);
        if (!neighborArtistIds.isEmpty()) {
            collect(artistRepository.findAllById(neighborArtistIds).stream()
                    .filter(neighbor -> needsCollection(neighbor, now))
                    .limit(ArtistSimilarSyncService.LINKED_TARGET)
                    .toList(), tally, Pace.FULL);
        }
    }

    // 아무도 기다리지 않는 즉시 수집(높은 평가·담기). 검색·미리듣기가 쓸 iTunes 한도를 남기려고 간격을 넓히고,
    // 아티스트 화면에서 시작한 디깅만 쓰는 레이블은 새벽 배치에 맡김.
    // 비슷한 아티스트 연결이 가장 길어 그 앞뒤에서 앞줄이 기다리면 멈추고 true. 끝낸 단계는 건너뛰므로 다시 부르면 이어짐.
    // 연결 도중에는 일부만 이은 결과가 수집 완료로 저장돼 멈추지 않음
    @Transactional(propagation = Propagation.NEVER)
    public boolean collectInBackground(Long itunesArtistId, String artistName, BooleanSupplier frontWaiting) {
        Tally tally = new Tally();
        Optional<Artist> seed = findOrRegister(itunesArtistId, artistName, tally);
        if (seed.isEmpty()) {
            return false;
        }
        Pace pace = new Pace(false,
                () -> frontWaiting.getAsBoolean() ? Duration.ZERO : properties.backgroundInterval());
        Long seedId = seed.get().getId();
        LocalDateTime now = LocalDateTime.now();
        if (needsCollection(seed.get(), now)) {
            collect(List.of(seed.get()), tally, pace);
        }
        if (frontWaiting.getAsBoolean()) {
            return true;
        }
        prepareSeed(seedId, now, tally, false, pace);
        if (frontWaiting.getAsBoolean()) {
            return true;
        }
        collect(dueArtists(List.of(seedId), now, ArtistSimilarSyncService.LINKED_TARGET), tally, pace);
        return false;
    }

    // 곡·앨범만 평가된 아티스트는 artists에 없을 수 있음. 곡에 적힌 iTunes ID와 이름으로 외부 호출 없이 등록
    private Optional<Artist> findOrRegister(Long itunesArtistId, String name, Tally tally) {
        if (itunesArtistId == null) {
            return Optional.empty();
        }
        Optional<Artist> known = artistRepository.findByItunesArtistId(itunesArtistId);
        if (known.isPresent() || name == null || name.isBlank()) {
            return known;
        }
        try {
            if (registrar.registerArtist(itunesArtistId, name.trim())) {
                tally.registered++;
            }
        } catch (DataIntegrityViolationException e) {
            // 같은 아티스트를 동시에 등록한 다른 요청이 먼저 저장
            log.debug("디깅 시드 아티스트가 이미 등록돼 있습니다.");
        }
        return artistRepository.findByItunesArtistId(itunesArtistId);
    }

    // 수집 사슬 2~3단계. 배치는 단계별 실행 상한을 지키고, 즉시 수집은 한 명이라 상한 없이 진행
    private void prepareSeed(Long artistId, LocalDateTime now, Tally tally, boolean capped, Pace pace) {
        Optional<Artist> artist = artistRepository.findById(artistId);
        if (artist.isEmpty()) {
            return;
        }
        if (needsMusicbrainzId(artist.get())
                && (!capped || tally.mediaChecked < properties.maxSeedMediaLookups())) {
            imageSync.syncArtist(artistId);
            tally.mediaChecked++;
            artist = artistRepository.findById(artistId);
        }
        if (artist.isPresent() && similarSync.needsCollection(artist.get(), now)
                && (!capped || tally.similarChecked < properties.maxSeedSimilarLookups())) {
            similarSync.syncArtist(artistId, pace.itunesInterval());
            tally.similarChecked++;
        }
    }

    // 비슷한 아티스트 수집은 MBID를 확인한 아티스트만 받음. 위키데이터를 쓸 수 없으면 사진 수집도 MBID를 찾지 못함
    private boolean needsMusicbrainzId(Artist artist) {
        return artist.getMusicbrainzId() == null && artist.getMbidCheckedAt() == null
                && imageSync.canCollect() && imageSync.needsCollection(artist);
    }

    private List<Artist> dueArtists(List<Long> seedIds, LocalDateTime now, int limit) {
        List<Long> ids = poolRepository.findDueArtistIds(seedIds, ArtistSimilarSyncService.LINKED_TARGET,
                now.minus(properties.foundRecheck()), now.minus(properties.noneRecheck()), limit);
        Map<Long, Artist> byId = artistRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(Artist::getId, Function.identity()));
        return ids.stream().map(byId::get).filter(Objects::nonNull).toList();
    }

    // 아티스트 10명씩 묶어 조회. 기본 스토어에 곡이 하나도 없는 아티스트만 KR 스토어로 한 번 더 조회
    private void collect(List<Artist> artists, Tally tally, Pace pace) {
        for (int from = 0; from < artists.size(); from += ItunesClient.ARTIST_LOOKUP_BATCH_SIZE) {
            List<Artist> batch = artists.subList(from,
                    Math.min(from + ItunesClient.ARTIST_LOOKUP_BATCH_SIZE, artists.size()));
            List<Long> ids = batch.stream().map(Artist::getItunesArtistId).toList();
            Map<Long, List<ItunesResultDto>> picked = topTracks(
                    itunes(() -> itunesClient.lookupArtistTopTracks(ids, null), pace), ids);
            List<Long> missing = ids.stream().filter(id -> !picked.containsKey(id)).toList();
            if (!missing.isEmpty()) {
                picked.putAll(topTracks(
                        itunes(() -> itunesClient.lookupArtistTopTracks(missing, FALLBACK_STORE), pace), missing));
            }
            for (Artist artist : batch) {
                save(artist, picked.getOrDefault(artist.getItunesArtistId(), List.of()), tally);
            }
            if (pace.labels()) {
                collectLabels(batch, tally, pace);
            }
        }
    }

    private <T> T itunes(Supplier<T> request, Pace pace) {
        return itunesCaller.call(request, pace.itunesInterval().get());
    }

    // 최근 앨범의 저작권 표기에서 레이블·유통사를 읽음. 기본 스토어에 앨범이 없는 아티스트만 KR 스토어로 보완.
    // 앨범이 하나도 없어도 확인 시각은 남김
    private void collectLabels(List<Artist> artists, Tally tally, Pace pace) {
        for (int from = 0; from < artists.size(); from += ItunesClient.ARTIST_LOOKUP_BATCH_SIZE) {
            List<Artist> batch = artists.subList(from,
                    Math.min(from + ItunesClient.ARTIST_LOOKUP_BATCH_SIZE, artists.size()));
            List<Long> ids = batch.stream().map(Artist::getItunesArtistId).toList();
            Map<Long, List<String>> copyrights = copyrights(
                    itunes(() -> itunesClient.lookupRecentAlbums(ids, null), pace), ids);
            List<Long> missing = ids.stream().filter(id -> !copyrights.containsKey(id)).toList();
            if (!missing.isEmpty()) {
                copyrights.putAll(copyrights(
                        itunes(() -> itunesClient.lookupRecentAlbums(missing, FALLBACK_STORE), pace), missing));
            }
            LocalDateTime checkedAt = LocalDateTime.now();
            for (Artist artist : batch) {
                try {
                    writer.replaceLabels(artist.getId(), ArtistLabelParser.parseAll(
                            copyrights.getOrDefault(artist.getItunesArtistId(), List.of()), artist.getName()), checkedAt);
                    tally.labelsChecked++;
                } catch (DataAccessException e) {
                    log.warn("디깅 레이블 저장 실패, 다음 아티스트로 넘어갑니다: {}", e.getClass().getSimpleName());
                }
            }
        }
    }

    // 아티스트마다 저작권 표기가 있는 앨범 결과. 앨범이 하나도 없는 아티스트는 빠짐
    static Map<Long, List<String>> copyrights(List<ItunesResultDto> results, List<Long> itunesArtistIds) {
        Map<Long, List<String>> byArtist = new HashMap<>();
        for (ItunesResultDto result : results) {
            if (COLLECTION_WRAPPER.equals(result.getWrapperType()) && itunesArtistIds.contains(result.getArtistId())) {
                List<String> copyrights = byArtist.computeIfAbsent(result.getArtistId(), id -> new ArrayList<>());
                if (result.getCopyright() != null && !result.getCopyright().isBlank()) {
                    copyrights.add(result.getCopyright());
                }
            }
        }
        return byArtist;
    }

    private void save(Artist artist, List<ItunesResultDto> tracks, Tally tally) {
        try {
            int saved = writer.replace(artist.getId(), tracks.stream().map(ItunesResultDto::toSong).toList(),
                    LocalDateTime.now());
            tally.artistsChecked++;
            if (saved > 0) {
                tally.artistsFound++;
                tally.tracks += saved;
            }
        } catch (DataAccessException e) {
            // 한 아티스트의 저장 실패로 나머지를 버리지 않음. 그 아티스트는 대기 상태로 남아 다음 실행에서 다시 봄
            log.warn("디깅 대표곡 저장 실패, 다음 아티스트로 넘어갑니다: {}", e.getClass().getSimpleName());
        }
    }

    // 응답 순서를 유지한 채 뮤직비디오·미리듣기 없는 곡을 빼고, 수록 음반만 다른 같은 곡은 하나로 묶어 상위 10곡
    static Map<Long, List<ItunesResultDto>> topTracks(List<ItunesResultDto> results, List<Long> itunesArtistIds) {
        Map<Long, List<ItunesResultDto>> byArtist = new HashMap<>();
        for (Long itunesArtistId : itunesArtistIds) {
            List<ItunesResultDto> songs = results.stream()
                    .filter(result -> TRACK_WRAPPER.equals(result.getWrapperType()))
                    .filter(result -> itunesArtistId.equals(result.getArtistId()))
                    .filter(result -> result.getTrackId() != null && result.getPreviewUrl() != null)
                    .toList();
            List<ItunesResultDto> top = SearchResultDuplicates.representatives(songs).stream()
                    .limit(ArtistDigTrack.MAX_POSITION)
                    .toList();
            if (!top.isEmpty()) {
                byArtist.put(itunesArtistId, top);
            }
        }
        return byArtist;
    }
}
