package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.CatalogSyncProperties;
import io.github.haengguk.wavespace.config.ReleaseSyncProperties;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ChartType;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.AlbumReleaseBackfillService.BackfillResult;
import io.github.haengguk.wavespace.services.catalog.AppleChartClient.ChartFeed;
import io.github.haengguk.wavespace.services.catalog.AppleChartClient.ChartFeedEntry;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Function;
import java.util.stream.Collectors;

// 최근 발매 앨범 수집. 순서는 발매일 채우기 → 앨범 차트의 최근 발매 → 알려진 아티스트 순회.
// 최근 windowDays일 발매만 저장하고 전체 디스코그래피는 저장하지 않음. 외부 호출은 트랜잭션 밖
@Slf4j
@Service
public class ReleaseSyncService {

    // interrupted: 조회 실패로 남은 단계를 다음 실행으로 넘김. skipReason이 있으면 실행하지 않음
    public record ReleaseSyncResult(BackfillResult backfill, int chartAdded, int artistsChecked, int artistAdded,
            boolean interrupted, String skipReason) {
    }

    // 국내 서비스라 국내 스토어 기준. 해외 발매도 대부분 KR 스토어에 있음
    private static final String ARTIST_STORE = "KR";
    // IN 절이 비지 않도록 넣는 값. iTunes 아티스트 ID는 양수
    private static final List<Long> NO_CHART_ARTISTS = List.of(-1L);

    private final AlbumReleaseBackfillService backfillService;
    private final AppleChartClient chartClient;
    private final ItunesClient itunesClient;
    private final AlbumRepository albumRepository;
    private final ArtistRepository artistRepository;
    private final AlbumReleaseWriter writer;
    private final ThrottledCaller feedCaller;
    private final ThrottledCaller itunesCaller;
    private final CatalogSyncProperties catalogProperties;
    private final ReleaseSyncProperties properties;
    private final AtomicBoolean running = new AtomicBoolean(false);

    public ReleaseSyncService(
            AlbumReleaseBackfillService backfillService,
            AppleChartClient chartClient,
            ItunesClient itunesClient,
            AlbumRepository albumRepository,
            ArtistRepository artistRepository,
            AlbumReleaseWriter writer,
            @Qualifier(CatalogConfig.CHART_FEED_CALLER) ThrottledCaller feedCaller,
            @Qualifier(CatalogConfig.ITUNES_BATCH_CALLER) ThrottledCaller itunesCaller,
            CatalogSyncProperties catalogProperties,
            ReleaseSyncProperties properties) {
        this.backfillService = backfillService;
        this.chartClient = chartClient;
        this.itunesClient = itunesClient;
        this.albumRepository = albumRepository;
        this.artistRepository = artistRepository;
        this.writer = writer;
        this.feedCaller = feedCaller;
        this.itunesCaller = itunesCaller;
        this.catalogProperties = catalogProperties;
        this.properties = properties;
    }

    // iTunes 조회가 실패하면 남은 단계까지 접어 호출 제한을 더 건드리지 않음. 그때까지 저장한 결과는 유지
    @Transactional(propagation = Propagation.NEVER)
    public ReleaseSyncResult sync() {
        if (!running.compareAndSet(false, true)) {
            log.warn("신보 수집이 이미 실행 중이어서 건너뜁니다.");
            return new ReleaseSyncResult(new BackfillResult(0, 0), 0, 0, 0, false, CatalogSyncService.ALREADY_RUNNING);
        }
        Tally tally = new Tally();
        BackfillResult backfill = new BackfillResult(0, 0);
        boolean interrupted = false;
        try {
            backfill = backfillService.fill();
            LocalDate today = LocalDate.now(ZoneId.of(catalogProperties.zone()));
            ReleaseWindow window = new ReleaseWindow(today.minusDays(properties.windowDays()), today);
            Set<Long> chartArtistIds = new HashSet<>();
            collectFromCharts(window, chartArtistIds, tally);
            collectFromArtists(window, chartArtistIds, tally);
        } catch (RuntimeException e) {
            // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록
            log.warn("신보 수집 중 조회 실패, 이번 실행을 접습니다: {}", e.getClass().getSimpleName());
            interrupted = true;
        } finally {
            running.set(false);
        }
        log.info("신보 수집 완료: 채운 발매일 {}개, 차트에서 {}개, 아티스트 {}명 확인해 {}개 저장",
                backfill.filled(), tally.chartAdded, tally.artistsChecked, tally.artistAdded);
        return new ReleaseSyncResult(backfill, tally.chartAdded, tally.artistsChecked, tally.artistAdded,
                interrupted, null);
    }

    // 피드 이름은 스토어 언어로 현지화돼 기존 앨범 행(lookup 이름)과 달라서 행은 lookup 결과로 만듦
    private void collectFromCharts(ReleaseWindow window, Set<Long> chartArtistIds, Tally tally) {
        for (String configured : catalogProperties.countries()) {
            String country = configured.toUpperCase(Locale.ROOT);
            ChartFeed feed;
            try {
                feed = feedCaller.call(() -> chartClient.fetch(country, ChartType.ALBUMS, catalogProperties.chartLimit()));
            } catch (RuntimeException e) {
                // 피드는 iTunes와 다른 서버라 한 국가가 실패해도 다음 국가와 아티스트 순회는 진행
                log.warn("{} 앨범 차트 피드 조회 실패, 이 국가는 건너뜁니다: {}", country, e.getClass().getSimpleName());
                continue;
            }
            List<Long> recentIds = new ArrayList<>();
            for (ChartFeedEntry entry : feed.entries()) {
                if (entry.artistId() != null) {
                    chartArtistIds.add(entry.artistId());
                }
                if (window.contains(entry.releaseDate()) && !recentIds.contains(entry.id())) {
                    recentIds.add(entry.id());
                }
            }
            tally.chartAdded += insertChartAlbums(country, recentIds, window);
        }
    }

    private int insertChartAlbums(String country, List<Long> recentIds, ReleaseWindow window) {
        Set<Long> stored = albumRepository.findByItunesCollectionIdIn(recentIds).stream()
                .map(Album::getItunesCollectionId)
                .collect(Collectors.toSet());
        List<Long> missing = recentIds.stream().filter(id -> !stored.contains(id)).toList();
        int added = 0;
        for (int from = 0; from < missing.size(); from += ItunesClient.LOOKUP_BATCH_SIZE) {
            List<Long> batch = missing.subList(from, Math.min(from + ItunesClient.LOOKUP_BATCH_SIZE, missing.size()));
            List<ItunesResultDto> results = itunesCaller.call(() -> itunesClient.lookupMany(batch, country));
            Map<Long, Album> albums = recentAlbums(results, window);
            albums.keySet().retainAll(batch);
            added += writer.insertNew(albums.values());
        }
        return added;
    }

    private void collectFromArtists(ReleaseWindow window, Set<Long> chartArtistIds, Tally tally) {
        if (properties.maxArtists() <= 0) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        List<Long> targetIds = artistRepository.findReleaseCheckTargetIds(
                now.minusDays(properties.recheckDays()), now.minusDays(properties.reviewDays()),
                chartArtistIds.isEmpty() ? NO_CHART_ARTISTS : chartArtistIds, properties.maxArtists());
        Map<Long, Artist> byId = artistRepository.findAllById(targetIds).stream()
                .collect(Collectors.toMap(Artist::getId, Function.identity()));
        List<Artist> targets = targetIds.stream().map(byId::get).filter(Objects::nonNull).toList();

        for (int from = 0; from < targets.size(); from += ItunesClient.ARTIST_LOOKUP_BATCH_SIZE) {
            List<Artist> batch = targets.subList(from,
                    Math.min(from + ItunesClient.ARTIST_LOOKUP_BATCH_SIZE, targets.size()));
            List<Long> itunesArtistIds = batch.stream().map(Artist::getItunesArtistId).toList();
            List<ItunesResultDto> results = itunesCaller.call(
                    () -> itunesClient.lookupRecentAlbums(itunesArtistIds, ARTIST_STORE));
            Collection<Album> albums = recentAlbums(results, window).values();
            tally.artistAdded += writer.insertNewAndMarkChecked(albums,
                    batch.stream().map(Artist::getId).toList(), LocalDateTime.now());
            tally.artistsChecked += batch.size();
        }
    }

    // 발매일은 피드가 아니라 lookup 값으로 다시 확인. 같은 앨범이 여러 아티스트에 걸려 오면 하나만
    private Map<Long, Album> recentAlbums(List<ItunesResultDto> results, ReleaseWindow window) {
        Map<Long, Album> albums = new LinkedHashMap<>();
        for (ItunesResultDto result : results) {
            if (!"collection".equals(result.getWrapperType()) || result.getCollectionId() == null
                    || result.getCollectionName() == null) {
                continue;
            }
            Album album = result.toAlbum();
            if (window.contains(album.getReleaseDate())) {
                albums.putIfAbsent(album.getItunesCollectionId(), album);
            }
        }
        return albums;
    }

    // 미래 발매(예약 판매)는 제외
    private record ReleaseWindow(LocalDate from, LocalDate to) {

        boolean contains(LocalDate date) {
            return date != null && !date.isBefore(from) && !date.isAfter(to);
        }
    }

    private static final class Tally {
        private int chartAdded;
        private int artistsChecked;
        private int artistAdded;
    }
}
