package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.ListenBrainzProperties;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.ArtistSimilar;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarWriter.LearnedMbid;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarWriter.SimilarLookup;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver.Resolved;
import io.github.haengguk.wavespace.services.catalog.ListenBrainzClient.SimilarArtist;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Supplier;

// 화면을 연 아티스트의 비슷한 아티스트를 ListenBrainz에서 받아 우리 아티스트로 연결.
// 연결은 이미 아는 MBID 먼저, 모자라면 MusicBrainz의 Apple Music 링크로 iTunes 아티스트를 찾아 등록
@Slf4j
@Service
public class ArtistSimilarSyncService {

    // 화면에 보이는 수. 이만큼 연결되면 나머지는 외부 호출 없이 이름만 저장
    public static final int LINKED_TARGET = 10;
    // 한 번 수집에서 MusicBrainz·iTunes를 부르는 상한. 초당 1회 한도라 작업자를 오래 붙잡지 않도록 제한
    static final int MAX_MUSICBRAINZ_LOOKUPS = 12;

    private final ArtistRepository artistRepository;
    private final ArtistSimilarWriter writer;
    private final ListenBrainzClient listenBrainzClient;
    private final MusicBrainzClient musicBrainzClient;
    private final ItunesArtistResolver artistResolver;
    private final ArtistImageOnDemandService imageOnDemand;
    private final ThrottledCaller listenBrainzCaller;
    private final ThrottledCaller musicBrainzCaller;
    private final ThrottledCaller itunesCaller;
    private final ListenBrainzProperties properties;

    public ArtistSimilarSyncService(ArtistRepository artistRepository, ArtistSimilarWriter writer,
            ListenBrainzClient listenBrainzClient, MusicBrainzClient musicBrainzClient,
            ItunesArtistResolver artistResolver, ArtistImageOnDemandService imageOnDemand,
            @Qualifier(CatalogConfig.LISTENBRAINZ_CALLER) ThrottledCaller listenBrainzCaller,
            @Qualifier(CatalogConfig.MUSICBRAINZ_CALLER) ThrottledCaller musicBrainzCaller,
            @Qualifier(CatalogConfig.ITUNES_BATCH_CALLER) ThrottledCaller itunesCaller,
            ListenBrainzProperties properties) {
        this.artistRepository = artistRepository;
        this.writer = writer;
        this.listenBrainzClient = listenBrainzClient;
        this.musicBrainzClient = musicBrainzClient;
        this.artistResolver = artistResolver;
        this.imageOnDemand = imageOnDemand;
        this.listenBrainzCaller = listenBrainzCaller;
        this.musicBrainzCaller = musicBrainzCaller;
        this.itunesCaller = itunesCaller;
        this.properties = properties;
    }

    public boolean canCollect() {
        return listenBrainzClient.configured();
    }

    // MBID를 아직 확인하지 않은 아티스트는 사진 수집이 채울 때까지 대기.
    // 곡 풀 확장이 아는 MBID로만 이은 아티스트는 다시 볼 때가 되지 않았어도 한 번 더
    public boolean needsCollection(Artist artist, LocalDateTime now) {
        if (!canCollect() || (artist.getMusicbrainzId() == null && artist.getMbidCheckedAt() == null)) {
            return false;
        }
        LocalDateTime checkedAt = artist.getSimilarCheckedAt();
        return switch (artist.getSimilarStatus()) {
            case PENDING -> true;
            case FOUND -> artist.getSimilarLinkedAt() == null || checkedAt == null
                    || checkedAt.isBefore(now.minus(properties.foundRecheck()));
            case NONE -> checkedAt == null || checkedAt.isBefore(now.minus(properties.noneRecheck()));
        };
    }

    // 아직 모으지 않았거나 곡 풀 확장이 아는 MBID로만 이어, 한 번 더 모으면 연결이 늘 수 있는 아티스트
    public boolean isUnfinished(Artist artist) {
        return canCollect() && (artist.getSimilarStatus() == ArtistImageStatus.PENDING
                || (artist.getSimilarStatus() == ArtistImageStatus.FOUND && artist.getSimilarLinkedAt() == null));
    }

    // ListenBrainz 실패는 기존 목록을 두고 false. MBID가 없다고 확인된 아티스트는 호출 없이 NONE
    @Transactional(propagation = Propagation.NEVER)
    public boolean syncArtist(Long artistId) {
        return syncArtist(artistId, () -> Duration.ZERO);
    }

    // itunesInterval은 새 아티스트를 등록할 때의 iTunes 호출 간격. 도중에 바뀔 수 있어 값 대신 묻는 함수로 받음
    @Transactional(propagation = Propagation.NEVER)
    public boolean syncArtist(Long artistId, Supplier<Duration> itunesInterval) {
        if (!canCollect()) {
            return false;
        }
        Optional<Artist> found = artistRepository.findById(artistId);
        if (found.isEmpty()) {
            return false;
        }
        Artist artist = found.get();
        String mbid = artist.getMusicbrainzId();
        if (mbid == null) {
            if (artist.getMbidCheckedAt() == null) {
                return false;
            }
            writer.replace(artistId, List.of(), List.of(), LocalDateTime.now());
            return true;
        }
        Optional<List<SimilarArtist>> similars = findSimilars(mbid);
        if (similars.isEmpty()) {
            return false;
        }
        List<LearnedMbid> learned = new ArrayList<>();
        List<SimilarLookup> lookups = lookups(similars.get(), link(artist, similars.get(), learned, itunesInterval));
        writer.replace(artistId, lookups, learned, LocalDateTime.now());
        requestMissingImages(lookups);
        return true;
    }

    // 곡 풀 확장용. 한 번에 많은 아티스트를 보므로 MusicBrainz와 사진 수집은 부르지 않고 이미 아는 MBID로만 연결.
    // MBID가 없거나 조회·저장이 실패하면 false. 실패한 아티스트는 다음 실행이 그 자리에서 멈추지 않도록 맨 뒤로
    @Transactional(propagation = Propagation.NEVER)
    public boolean syncKnownLinks(Long artistId) {
        Optional<Artist> artist = artistRepository.findById(artistId);
        if (!canCollect() || artist.isEmpty() || artist.get().getMusicbrainzId() == null) {
            return false;
        }
        Optional<List<SimilarArtist>> similars = findSimilars(artist.get().getMusicbrainzId());
        if (similars.isEmpty()) {
            writer.postpone(artistId, LocalDateTime.now());
            return false;
        }
        try {
            writer.replaceKnownLinks(artistId, lookups(similars.get(), knownLinks(artist.get(), similars.get())),
                    LocalDateTime.now());
            return true;
        } catch (DataAccessException e) {
            log.warn("비슷한 아티스트 저장 실패, 다음 아티스트로 넘어갑니다: {}", e.getClass().getSimpleName());
            writer.postpone(artistId, LocalDateTime.now());
            return false;
        }
    }

    // 실패하면 빈 값. 비슷한 아티스트가 없는 것은 빈 목록
    private Optional<List<SimilarArtist>> findSimilars(String mbid) {
        try {
            return Optional.of(listenBrainzCaller.call(() -> listenBrainzClient.findSimilarArtists(mbid)).stream()
                    .limit(ArtistSimilar.MAX_POSITION)
                    .toList());
        } catch (RuntimeException e) {
            log.warn("ListenBrainz 비슷한 아티스트 조회 실패, 기존 목록 유지: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    private static List<SimilarLookup> lookups(List<SimilarArtist> similars, Map<String, Long> links) {
        return similars.stream()
                .map(similar -> new SimilarLookup(similar.mbid(), similar.name(), similar.score(),
                        links.get(similar.mbid())))
                .toList();
    }

    // 자기 자신은 연결하지 않음
    private Map<String, Long> knownLinks(Artist artist, List<SimilarArtist> similars) {
        Map<String, Long> links = new HashMap<>();
        if (similars.isEmpty()) {
            return links;
        }
        for (Artist known : artistRepository.findByMusicbrainzIdIn(
                similars.stream().map(SimilarArtist::mbid).toList())) {
            if (!known.getId().equals(artist.getId())) {
                links.putIfAbsent(known.getMusicbrainzId(), known.getId());
            }
        }
        return links;
    }

    // 점수 순으로 보며 연결이 LINKED_TARGET명이 될 때까지만 외부 호출. 자기 자신은 연결하지 않음
    private Map<String, Long> link(Artist artist, List<SimilarArtist> similars, List<LearnedMbid> learned,
            Supplier<Duration> itunesInterval) {
        Map<String, Long> links = knownLinks(artist, similars);
        Set<Long> linked = new LinkedHashSet<>();
        int lookups = 0;
        boolean musicBrainzAvailable = musicBrainzClient.configured();
        for (SimilarArtist similar : similars) {
            if (linked.size() >= LINKED_TARGET) {
                break;
            }
            Long linkedId = links.get(similar.mbid());
            if (linkedId == null && musicBrainzAvailable && lookups < MAX_MUSICBRAINZ_LOOKUPS) {
                lookups++;
                List<Long> itunesIds;
                try {
                    itunesIds = musicBrainzCaller.call(() -> musicBrainzClient.findAppleMusicArtistIds(similar.mbid()));
                } catch (RuntimeException e) {
                    log.warn("MusicBrainz 링크 조회 실패, 이번 수집은 아는 MBID로만 연결: {}",
                            e.getClass().getSimpleName());
                    musicBrainzAvailable = false;
                    continue;
                }
                linkedId = itunesIds.size() == 1 ? resolve(similar.name(), itunesIds.get(0), itunesInterval)
                        : null;
                if (linkedId != null && !linkedId.equals(artist.getId())) {
                    links.put(similar.mbid(), linkedId);
                    learned.add(new LearnedMbid(linkedId, similar.mbid()));
                } else {
                    linkedId = null;
                }
            }
            if (linkedId != null) {
                linked.add(linkedId);
            }
        }
        return links;
    }

    // 우리에게 없는 아티스트는 iTunes로 확인해 등록. 실패하면 이번에는 이름만 저장
    private Long resolve(String name, Long itunesArtistId, Supplier<Duration> itunesInterval) {
        Optional<Artist> known = artistRepository.findByItunesArtistId(itunesArtistId);
        if (known.isPresent()) {
            return known.get().getId();
        }
        try {
            Optional<Resolved> resolved = itunesCaller.call(
                    () -> artistResolver.registerFromItunes(name, itunesArtistId), itunesInterval);
            return resolved.flatMap(found -> artistRepository.findByItunesArtistId(found.itunesArtistId()))
                    .map(Artist::getId)
                    .orElse(null);
        } catch (RuntimeException e) {
            log.warn("비슷한 아티스트 iTunes 확인 실패: {}", e.getClass().getSimpleName());
            return null;
        }
    }

    // 화면에 보일 아티스트 가운데 사진을 아직 모르는 아티스트는 사진 즉시 수집 큐로. 직접 연 아티스트보다 뒤에 처리
    private void requestMissingImages(List<SimilarLookup> lookups) {
        List<Long> shown = lookups.stream()
                .map(SimilarLookup::similarArtistId)
                .filter(Objects::nonNull)
                .distinct()
                .limit(LINKED_TARGET)
                .toList();
        artistRepository.findAllById(shown).stream()
                .filter(target -> target.getImageStatus() == ArtistImageStatus.PENDING)
                .forEach(imageOnDemand::requestLinked);
    }
}
