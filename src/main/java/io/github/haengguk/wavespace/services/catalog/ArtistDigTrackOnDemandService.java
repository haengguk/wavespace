package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.DigPoolProperties;
import io.github.haengguk.wavespace.models.RatingScale;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

// 높게 평가한 아티스트를 새벽 배치를 기다리지 않고 디깅 시드로 수집. 요청 스레드는 큐에 넣고 바로 응답
@Slf4j
@Service
public class ArtistDigTrackOnDemandService {

    private static final int COOLDOWN_PRUNE_SIZE = 10_000;

    private final ArtistDigTrackSyncService syncService;
    private final DigPoolProperties properties;
    private final ThreadPoolExecutor executor;
    private final Set<Long> inFlight = ConcurrentHashMap.newKeySet();
    private final Map<Long, Instant> lastRequested = new ConcurrentHashMap<>();

    public ArtistDigTrackOnDemandService(ArtistDigTrackSyncService syncService, DigPoolProperties properties) {
        this.syncService = syncService;
        this.properties = properties;
        // 외부 API를 한 줄로 부르므로 작업자 하나. 큐가 차면 거절하고 새벽 배치에 맡김
        this.executor = new ThreadPoolExecutor(1, 1, 0L, TimeUnit.MILLISECONDS,
                new ArrayBlockingQueue<>(Math.max(1, properties.onDemandQueueCapacity())), runnable -> {
                    Thread thread = new Thread(runnable, "artist-dig-on-demand");
                    thread.setDaemon(true);
                    return thread;
                });
    }

    // 리뷰 저장 뒤 호출. 4.0점 미만이거나 아티스트를 모르면 무시. 큐에 넣었으면 true
    public boolean requestForRating(Long itunesArtistId, String artistName, BigDecimal rating) {
        if (rating == null || RatingScale.toHalf(rating) < ArtistDigTrackSyncService.SEED_MIN_RATING_HALF) {
            return false;
        }
        return request(itunesArtistId, artistName);
    }

    public boolean request(Long itunesArtistId, String artistName) {
        return request(itunesArtistId, artistName, List.of());
    }

    // 같은 아티스트는 쿨다운 안에 한 번만. 수집이 큐에 있거나 진행 중이면 true.
    // neighborArtistIds는 아티스트 시드 디깅의 대체 출처로 고른 아티스트(artists.id)이고 대표곡을 이어서 모음
    public boolean request(Long itunesArtistId, String artistName, List<Long> neighborArtistIds) {
        if (!properties.onDemandEnabled() || itunesArtistId == null) {
            return false;
        }
        if (inFlight.contains(itunesArtistId)) {
            return true;
        }
        Instant now = Instant.now();
        Instant last = lastRequested.get(itunesArtistId);
        if (last != null && Duration.between(last, now).compareTo(properties.onDemandCooldown()) < 0) {
            return false;
        }
        if (!inFlight.add(itunesArtistId)) {
            return true;
        }
        pruneCooldowns(now);
        lastRequested.put(itunesArtistId, now);
        try {
            List<Long> neighbors = List.copyOf(neighborArtistIds);
            executor.execute(() -> collect(itunesArtistId, artistName, neighbors));
            return true;
        } catch (RejectedExecutionException e) {
            inFlight.remove(itunesArtistId);
            log.debug("디깅 대표곡 즉시 수집 큐가 가득 차 새벽 배치로 넘깁니다.");
            return false;
        }
    }

    private void collect(Long itunesArtistId, String artistName, List<Long> neighborArtistIds) {
        try {
            if (neighborArtistIds.isEmpty()) {
                syncService.collectForSeed(itunesArtistId, artistName);
            } else {
                syncService.collectForSeed(itunesArtistId, artistName, neighborArtistIds);
            }
        } catch (RuntimeException e) {
            log.warn("디깅 대표곡 즉시 수집 실패: {}", e.getClass().getSimpleName());
        } finally {
            inFlight.remove(itunesArtistId);
        }
    }

    private void pruneCooldowns(Instant now) {
        if (lastRequested.size() < COOLDOWN_PRUNE_SIZE) {
            return;
        }
        Instant expired = now.minus(properties.onDemandCooldown());
        lastRequested.values().removeIf(requested -> requested.isBefore(expired));
    }

    @PreDestroy
    void shutdown() {
        executor.shutdownNow();
    }
}
