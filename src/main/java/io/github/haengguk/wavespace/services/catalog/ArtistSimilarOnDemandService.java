package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.ListenBrainzProperties;
import io.github.haengguk.wavespace.models.Artist;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

// 비슷한 아티스트는 정기 배치 없이 화면을 연 아티스트만 수집. 요청 스레드는 큐에 넣고 바로 응답
@Slf4j
@Service
public class ArtistSimilarOnDemandService {

    private static final int COOLDOWN_PRUNE_SIZE = 10_000;

    private final ArtistSimilarSyncService syncService;
    private final ListenBrainzProperties properties;
    private final ThreadPoolExecutor executor;
    private final Set<Long> inFlight = ConcurrentHashMap.newKeySet();
    private final Map<Long, Instant> lastRequested = new ConcurrentHashMap<>();

    public ArtistSimilarOnDemandService(ArtistSimilarSyncService syncService, ListenBrainzProperties properties) {
        this.syncService = syncService;
        this.properties = properties;
        // 외부 API를 한 줄로 부르므로 작업자 하나. 큐가 차면 거절하고 다음 방문에 맡김
        this.executor = new ThreadPoolExecutor(1, 1, 0L, TimeUnit.MILLISECONDS,
                new ArrayBlockingQueue<>(Math.max(1, properties.onDemandQueueCapacity())), runnable -> {
                    Thread thread = new Thread(runnable, "artist-similar-on-demand");
                    thread.setDaemon(true);
                    return thread;
                });
    }

    // 수집이 큐에 있거나 진행 중이면 true
    public boolean request(Artist artist) {
        if (!syncService.needsCollection(artist, LocalDateTime.now())) {
            return false;
        }
        Long artistId = artist.getId();
        if (inFlight.contains(artistId)) {
            return true;
        }
        Instant now = Instant.now();
        Instant last = lastRequested.get(artistId);
        if (last != null && Duration.between(last, now).compareTo(properties.onDemandCooldown()) < 0) {
            return false;
        }
        if (!inFlight.add(artistId)) {
            return true;
        }
        pruneCooldowns(now);
        lastRequested.put(artistId, now);
        try {
            executor.execute(() -> collect(artistId));
            return true;
        } catch (RejectedExecutionException e) {
            inFlight.remove(artistId);
            log.debug("비슷한 아티스트 즉시 수집 큐가 가득 차 다음 방문으로 넘깁니다.");
            return false;
        }
    }

    private void collect(Long artistId) {
        try {
            syncService.syncArtist(artistId);
        } catch (RuntimeException e) {
            log.warn("비슷한 아티스트 즉시 수집 실패: {}", e.getClass().getSimpleName());
        } finally {
            inFlight.remove(artistId);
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
