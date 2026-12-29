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
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.TransactionException;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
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

    private static final int SAVE_BATCH_SIZE = 50;
    // 스토어를 모르는 곡을 묶는 키
    private static final String UNKNOWN_STORE = "";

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

    // missing: 첫 조회에서 빠진 곡, recovered: 그중 같은 스토어를 다시 조회해 찾은 곡. 묶음이 커서 생긴 누락을 보는 값이라
    // 스토어를 모르는 곡은 둘 다에서 제외. saveFailed: 저장할 수 없어 건너뛴 곡. stopReason이 있으면 남은 곡을 다음 실행으로 넘김
    public record RevalidationResult(int calls, int updated, int unavailable, int missing, int recovered,
            int saveFailed, StopReason stopReason, String skipReason) {

        static RevalidationResult notRun(String skipReason) {
            return new RevalidationResult(0, 0, 0, 0, 0, 0, null, skipReason);
        }
    }

    // 재검증을 도중에 접은 이유
    public enum StopReason {
        LOOKUP_FAILED, SAVE_FAILED
    }

    // 실행 하나의 남은 호출과 집계
    private static final class Tally {
        private int remainingCalls;
        private int updated;
        private int unavailable;
        // 스토어를 아는데 첫 조회에서 빠진 곡
        private final Set<Long> missing = new HashSet<>();
        private int recovered;
        private int saveFailed;

        private Tally(int maxCalls) {
            this.remainingCalls = maxCalls;
        }

        private void add(CatalogSongWriter.Outcome outcome) {
            updated += outcome.updated();
            unavailable += outcome.unavailable();
        }
    }

    @Transactional(propagation = Propagation.NEVER)
    public RevalidationResult revalidate() {
        return revalidate(properties.revalidateMaxCalls());
    }

    // 확인한 지 오래된 곡부터 maxCalls번까지 조회해 정보를 갱신. 응답에 없는 곡은 한 번 더 조회해 또 없을 때만 UNAVAILABLE로
    // 표시하고 리뷰와 좋아요는 유지. 조회가 실패하면 호출 제한을 더 건드리지 않도록 그 시점에서 중단
    @Transactional(propagation = Propagation.NEVER)
    public RevalidationResult revalidate(int maxCalls) {
        if (maxCalls <= 0) {
            return RevalidationResult.notRun(null);
        }
        if (!revalidating.compareAndSet(false, true)) {
            log.warn("재검증이 이미 실행 중이어서 건너뜁니다.");
            return RevalidationResult.notRun(ALREADY_RUNNING);
        }
        Tally tally = new Tally(maxCalls);
        StopReason stopReason = null;
        try {
            Map<String, List<Long>> byStore = selectByStore(maxCalls);
            try {
                confirmMissing(revalidateStores(byStore, tally), tally);
            } catch (DataAccessException | TransactionException e) {
                log.warn("재검증 중 저장 실패, 이번 실행을 접습니다: {}", e.getClass().getSimpleName());
                stopReason = StopReason.SAVE_FAILED;
            } catch (RuntimeException e) {
                // 예외 메시지에 요청 주소가 담길 수 있어 종류만 기록
                log.warn("재검증 중 조회 실패, 이번 실행을 접습니다: {}", e.getClass().getSimpleName());
                stopReason = StopReason.LOOKUP_FAILED;
            }
        } finally {
            revalidating.set(false);
        }
        int calls = maxCalls - tally.remainingCalls;
        log.info("재검증 완료: 호출 {}회, 갱신 {}곡, 스토어에서 사라진 곡 {}곡, 처음 빠진 {}곡 중 {}곡 되찾음, 저장 실패로 건너뛴 곡 {}곡",
                calls, tally.updated, tally.unavailable, tally.missing.size(), tally.recovered, tally.saveFailed);
        return new RevalidationResult(calls, tally.updated, tally.unavailable, tally.missing.size(), tally.recovered,
                tally.saveFailed, stopReason, null);
    }

    // 확인한 지 오래된 곡부터 스토어별로 나눔. 빠진 곡을 다시 조회할 호출을 나라마다 하나씩 남기지 않으면 사라진 곡을 확정하지
    // 못해 같은 곡이 매일 맨 앞에 옴. 새 호출이 필요한 곡은 상한에서 멈추고, 이미 잡은 묶음의 빈자리는 다음 곡으로 채움
    private Map<String, List<Long>> selectByStore(int maxCalls) {
        int batchSize = properties.revalidateBatchSize();
        Map<String, List<Long>> byStore = new LinkedHashMap<>();
        Set<String> retryCountries = new HashSet<>();
        int calls = 0;
        for (Song song : songRepository.findRevalidationCandidates(PageRequest.of(0, maxCalls * batchSize))) {
            String store = song.getStoreCountry() == null ? UNKNOWN_STORE : song.getStoreCountry();
            List<Long> ids = byStore.getOrDefault(store, List.of());
            if (ids.size() % batchSize == 0) {
                int reserved = retryCountries.size() + (retryCountries.contains(retryCountry(store)) ? 0 : 1);
                // 상한이 1이어도 첫 조회 한 번은 보장
                if (calls > 0 && calls + 1 + reserved > maxCalls) {
                    continue;
                }
                calls++;
                retryCountries.add(retryCountry(store));
            }
            byStore.computeIfAbsent(store, key -> new ArrayList<>()).add(song.getItunesTrackId());
        }
        return byStore;
    }

    // 첫 조회. 응답에 있는 곡만 저장하고, 없는 곡은 다시 조회할 나라별로 모아 반환
    private Map<String, List<Long>> revalidateStores(Map<String, List<Long>> byStore, Tally tally) {
        Map<String, List<Long>> missingByCountry = new LinkedHashMap<>();
        byStore.forEach((store, ids) -> {
            boolean knownStore = !store.equals(UNKNOWN_STORE);
            for (List<Long> batch : split(ids, properties.revalidateBatchSize())) {
                Map<Long, Song> fresh = lookUpAll(batch, knownStore ? store : null, tally);
                // 응답이 통째로 비면 곡이 모두 내려갔다기보다 일시 장애일 가능성이 커서 확인 시각만 남김
                if (fresh.isEmpty()) {
                    log.warn("재검증 조회 결과가 비어 상태를 바꾸지 않습니다. 스토어={}", knownStore ? store : "기본");
                    LocalDateTime checkedAt = LocalDateTime.now();
                    split(batch, SAVE_BATCH_SIZE).forEach(part -> songWriter.stamp(part, checkedAt));
                    continue;
                }
                save(batch.stream().filter(fresh::containsKey).toList(), fresh, tally);
                List<Long> missing = batch.stream().filter(id -> !fresh.containsKey(id)).toList();
                if (!missing.isEmpty()) {
                    missingByCountry.computeIfAbsent(retryCountry(store), key -> new ArrayList<>()).addAll(missing);
                    if (knownStore) {
                        tally.missing.addAll(missing);
                    }
                }
            }
        });
        return missingByCountry;
    }

    // 두 번째 조회. 한 나라가 남은 호출을 다 쓰지 않도록 나라마다 한 묶음씩 번갈아 조회. 호출이 모자라 확인하지 못한 곡은
    // 상태와 확인 시각을 그대로 두어 다음 실행에서 가장 먼저 다시 확인
    private void confirmMissing(Map<String, List<Long>> missingByCountry, Tally tally) {
        int batchSize = properties.revalidateBatchSize();
        int longest = missingByCountry.values().stream().mapToInt(List::size).max().orElse(0);
        for (int from = 0; from < longest; from += batchSize) {
            for (Map.Entry<String, List<Long>> group : missingByCountry.entrySet()) {
                List<Long> ids = group.getValue();
                if (from >= ids.size() || tally.remainingCalls == 0) {
                    continue;
                }
                List<Long> batch = ids.subList(from, Math.min(from + batchSize, ids.size()));
                Map<Long, Song> fresh = lookUpAll(batch, group.getKey(), tally);
                save(batch, fresh, tally);
                tally.recovered += (int) fresh.keySet().stream().filter(tally.missing::contains).count();
            }
        }
    }

    // 곡 행을 오래 잠그면 그 사이 리뷰와 좋아요가 기다리므로 조회 묶음보다 잘게 나눠 저장
    private void save(List<Long> ids, Map<Long, Song> fresh, Tally tally) {
        LocalDateTime checkedAt = LocalDateTime.now();
        for (List<Long> part : split(ids, SAVE_BATCH_SIZE)) {
            try {
                tally.add(songWriter.apply(part, fresh, checkedAt));
            } catch (DataIntegrityViolationException e) {
                saveOneByOne(part, fresh, checkedAt, tally);
            }
        }
    }

    // 저장할 수 없는 곡이 섞인 묶음은 한 곡씩 다시 저장. 문제 곡에 확인 시각을 남기지 않으면 다음 실행에서도 맨 앞에 와서
    // 뒤에 있는 곡을 계속 막음
    private void saveOneByOne(List<Long> ids, Map<Long, Song> fresh, LocalDateTime checkedAt, Tally tally) {
        for (Long id : ids) {
            try {
                tally.add(songWriter.apply(List.of(id), fresh, checkedAt));
            } catch (DataIntegrityViolationException e) {
                log.warn("재검증 결과를 저장할 수 없어 곡을 건너뜁니다. iTunes ID={}", id);
                songWriter.stamp(List.of(id), checkedAt);
                tally.saveFailed++;
            }
        }
    }

    // 스토어를 모르는 곡은 기본 스토어에 없다는 것만으로 내리지 않고 KR 스토어에서 확인
    private static String retryCountry(String store) {
        return store.equals(UNKNOWN_STORE) ? "KR" : store;
    }

    private static List<List<Long>> split(List<Long> ids, int size) {
        List<List<Long>> parts = new ArrayList<>();
        for (int from = 0; from < ids.size(); from += size) {
            parts.add(ids.subList(from, Math.min(from + size, ids.size())));
        }
        return parts;
    }

    private Map<Long, Song> lookUpAll(List<Long> batch, String country, Tally tally) {
        tally.remainingCalls--;
        List<ItunesResultDto> results = itunesCaller.call(() -> itunesClient.lookupMany(batch, country));
        Set<Long> requested = Set.copyOf(batch);
        Map<Long, Song> songs = new HashMap<>();
        for (ItunesResultDto result : results) {
            if (result.getTrackId() != null && requested.contains(result.getTrackId())) {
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
