package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.CatalogSyncProperties;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.ChartType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.AppleChartClient.ChartFeed;
import io.github.haengguk.wavespace.services.catalog.AppleChartClient.ChartFeedEntry;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;

// 외부 호출은 트랜잭션 밖에서 모두 끝내고, 저장은 CatalogChartWriter의 짧은 트랜잭션 하나로 한다.
@Slf4j
@Service
public class CatalogSyncService {

    // skipReason이 있으면 실행하지 않고 건너뜀
    public record SyncResult(int succeededCharts, int failedCharts, String skipReason) {

        static SyncResult skipped(String reason) {
            return new SyncResult(0, 0, reason);
        }
    }

    static final String ALREADY_RUNNING = "이미 실행 중이라 건너뜀";

    private final AppleChartClient chartClient;
    private final ItunesClient itunesClient;
    private final CatalogChartWriter chartWriter;
    private final CatalogSongWriter songWriter;
    private final SongRepository songRepository;
    private final ThrottledCaller feedCaller;
    private final ThrottledCaller itunesCaller;
    private final CatalogSyncProperties properties;
    private final AtomicBoolean running = new AtomicBoolean(false);
    private final AtomicBoolean revalidating = new AtomicBoolean(false);

    public CatalogSyncService(
            AppleChartClient chartClient,
            ItunesClient itunesClient,
            CatalogChartWriter chartWriter,
            CatalogSongWriter songWriter,
            SongRepository songRepository,
            @Qualifier(CatalogConfig.CHART_FEED_CALLER) ThrottledCaller feedCaller,
            @Qualifier(CatalogConfig.ITUNES_BATCH_CALLER) ThrottledCaller itunesCaller,
            CatalogSyncProperties properties) {
        this.chartClient = chartClient;
        this.itunesClient = itunesClient;
        this.chartWriter = chartWriter;
        this.songWriter = songWriter;
        this.songRepository = songRepository;
        this.feedCaller = feedCaller;
        this.itunesCaller = itunesCaller;
        this.properties = properties;
    }

    // 차트마다 독립적으로 처리한다. 한 차트가 실패해도 그 차트의 기존 값만 유지되고 나머지는 갱신된다.
    @Transactional(propagation = Propagation.NEVER)
    public SyncResult syncCharts() {
        if (!running.compareAndSet(false, true)) {
            log.warn("차트 동기화가 이미 실행 중이어서 건너뜁니다.");
            return SyncResult.skipped(ALREADY_RUNNING);
        }
        int succeeded = 0;
        int failed = 0;
        try {
            for (String country : properties.countries()) {
                for (ChartType type : ChartType.values()) {
                    try {
                        int saved = syncChart(country.toUpperCase(Locale.ROOT), type);
                        succeeded += saved > 0 ? 1 : 0;
                        failed += saved > 0 ? 0 : 1;
                    } catch (RuntimeException e) {
                        // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록한다.
                        log.warn("{} {} 차트 동기화 실패, 기존 차트를 유지합니다: {}", country, type,
                                e.getClass().getSimpleName());
                        failed++;
                    }
                }
            }
        } finally {
            running.set(false);
        }
        log.info("차트 동기화 완료: 성공 {}개, 실패 {}개", succeeded, failed);
        return new SyncResult(succeeded, failed, null);
    }

    private int syncChart(String country, ChartType type) {
        ChartFeed feed = feedCaller.call(() -> chartClient.fetch(country, type, properties.chartLimit()));
        if (type == ChartType.ALBUMS) {
            return chartWriter.replaceAlbumChart(country, feed.updated(), feed.entries());
        }

        List<Long> rankedIds = feed.entries().stream().map(ChartFeedEntry::id).distinct().toList();
        List<Song> lookedUp = lookUpMissing(country, rankedIds);
        return chartWriter.replaceSongChart(country, feed.updated(), rankedIds, lookedUp);
    }

    // interrupted: 조회 실패로 남은 곡을 다음 실행으로 넘김
    public record RevalidationResult(int calls, int updated, int unavailable, boolean interrupted,
            String skipReason) {
    }

    @Transactional(propagation = Propagation.NEVER)
    public RevalidationResult revalidate() {
        return revalidate(properties.revalidateMaxCalls());
    }

    // 확인한 지 오래된 곡부터 maxCalls번까지 다시 조회해 정보를 갱신하고, 스토어에서 사라진 곡은 UNAVAILABLE로 표시한다.
    // 리뷰와 좋아요는 지우지 않는다. 조회가 실패하면 그 시점에서 실행을 접어 호출 제한을 더 건드리지 않는다.
    @Transactional(propagation = Propagation.NEVER)
    public RevalidationResult revalidate(int maxCalls) {
        if (maxCalls <= 0) {
            return new RevalidationResult(0, 0, 0, false, null);
        }
        if (!revalidating.compareAndSet(false, true)) {
            log.warn("재검증이 이미 실행 중이어서 건너뜁니다.");
            return new RevalidationResult(0, 0, 0, false, ALREADY_RUNNING);
        }
        int[] totals = new int[3];
        boolean interrupted = false;
        try {
            List<Song> candidates = songRepository.findRevalidationCandidates(
                    PageRequest.of(0, maxCalls * ItunesClient.LOOKUP_BATCH_SIZE));
            // 곡을 가져온 스토어별로 묶어 조회한다. 스토어를 모르는 곡은 빈 키로 묶는다.
            Map<String, List<Long>> byStore = new LinkedHashMap<>();
            for (Song song : candidates) {
                byStore.computeIfAbsent(song.getStoreCountry() == null ? "" : song.getStoreCountry(),
                        key -> new ArrayList<>()).add(song.getItunesTrackId());
            }
            int[] remainingCalls = {maxCalls};
            try {
                for (Map.Entry<String, List<Long>> group : byStore.entrySet()) {
                    List<Long> ids = group.getValue();
                    for (int from = 0; from < ids.size() && remainingCalls[0] > 0;
                            from += ItunesClient.LOOKUP_BATCH_SIZE) {
                        List<Long> batch = ids.subList(from, Math.min(from + ItunesClient.LOOKUP_BATCH_SIZE, ids.size()));
                        revalidateBatch(group.getKey(), batch, remainingCalls, totals);
                    }
                }
            } catch (RuntimeException e) {
                // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록한다.
                log.warn("재검증 중 조회 실패, 이번 실행을 접습니다: {}", e.getClass().getSimpleName());
                interrupted = true;
            }
            totals[0] = maxCalls - remainingCalls[0];
        } finally {
            revalidating.set(false);
        }
        log.info("재검증 완료: 호출 {}회, 갱신 {}곡, 스토어에서 사라진 곡 {}곡", totals[0], totals[1], totals[2]);
        return new RevalidationResult(totals[0], totals[1], totals[2], interrupted, null);
    }

    private void revalidateBatch(String store, List<Long> batch, int[] remainingCalls, int[] totals) {
        String country = store.isEmpty() ? null : store;
        Map<Long, Song> fresh = lookUpAll(batch, country, remainingCalls);
        LocalDateTime checkedAt = LocalDateTime.now();

        // 응답이 통째로 비면 곡이 모두 내려갔다기보다 일시 장애일 가능성이 커서 상태를 바꾸지 않는다.
        if (fresh.isEmpty()) {
            log.warn("재검증 조회 결과가 비어 상태를 바꾸지 않습니다. 스토어={}", store.isEmpty() ? "기본" : store);
            songWriter.stamp(batch, checkedAt);
            return;
        }

        List<Long> decided = new ArrayList<>(batch);
        // 스토어를 모르는 곡은 기본 스토어에 없다는 것만으로 내리지 않고 KR 스토어에서 한 번 더 확인한다.
        List<Long> missing = batch.stream().filter(id -> !fresh.containsKey(id)).toList();
        if (country == null && !missing.isEmpty()) {
            if (remainingCalls[0] > 0) {
                fresh.putAll(lookUpAll(missing, "KR", remainingCalls));
            } else {
                decided.removeAll(missing);
            }
        }

        CatalogSongWriter.Outcome outcome = songWriter.apply(decided, fresh, checkedAt);
        totals[1] += outcome.updated();
        totals[2] += outcome.unavailable();
    }

    private Map<Long, Song> lookUpAll(List<Long> batch, String country, int[] remainingCalls) {
        remainingCalls[0]--;
        List<ItunesResultDto> results = itunesCaller.call(() -> itunesClient.lookupMany(batch, country));
        Map<Long, Song> songs = new HashMap<>();
        for (ItunesResultDto result : results) {
            if (result.getTrackId() != null && batch.contains(result.getTrackId())) {
                songs.put(result.getTrackId(), result.toSong());
            }
        }
        return songs;
    }

    // 이미 저장된 곡은 다시 조회하지 않는다. 하나라도 실패하면 예외로 빠져 아무것도 저장하지 않는다.
    private List<Song> lookUpMissing(String country, List<Long> rankedIds) {
        if (rankedIds.isEmpty()) {
            return List.of();
        }
        Set<Long> known = songRepository.findByItunesTrackIdIn(rankedIds).stream()
                .map(Song::getItunesTrackId)
                .collect(Collectors.toSet());
        List<Long> missing = rankedIds.stream().filter(id -> !known.contains(id)).toList();

        List<Song> songs = new ArrayList<>();
        for (int from = 0; from < missing.size(); from += ItunesClient.LOOKUP_BATCH_SIZE) {
            List<Long> batch = missing.subList(from, Math.min(from + ItunesClient.LOOKUP_BATCH_SIZE, missing.size()));
            // KR 차트의 곡은 기본 스토어에 없을 수 있어 해당 국가 스토어로 조회한다.
            List<ItunesResultDto> results = itunesCaller.call(() -> itunesClient.lookupMany(batch, country));
            results.stream()
                    .filter(result -> result.getTrackId() != null && batch.contains(result.getTrackId()))
                    .map(ItunesResultDto::toSong)
                    .forEach(songs::add);
        }
        return songs;
    }
}
