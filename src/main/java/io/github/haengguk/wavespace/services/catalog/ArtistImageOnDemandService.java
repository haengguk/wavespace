package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.ArtistMediaProperties;
import io.github.haengguk.wavespace.models.Artist;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

// 아티스트 화면을 처음 연 순간 그 아티스트의 사진을 정기 배치를 기다리지 않고 수집.
// 요청 스레드는 큐에 넣기만 하고 바로 응답. 외부 API 간격은 배치와 같은 호출기를 공유해 지킴
@Slf4j
@Service
public class ArtistImageOnDemandService {

    // 쿨다운 기록이 끝없이 늘지 않도록 정리를 시작하는 크기
    private static final int COOLDOWN_PRUNE_SIZE = 10_000;

    private final ArtistImageSyncService syncService;
    private final ArtistMediaProperties properties;
    private final ThreadPoolExecutor executor;
    // 큐에 있거나 수집 중인 아티스트. 같은 아티스트를 겹쳐 넣지 않음
    private final Set<Long> inFlight = ConcurrentHashMap.newKeySet();
    private final Map<Long, Instant> lastRequested = new ConcurrentHashMap<>();

    public ArtistImageOnDemandService(ArtistImageSyncService syncService, ArtistMediaProperties properties) {
        this.syncService = syncService;
        this.properties = properties;
        // 외부 API를 한 줄로 부르므로 작업자 하나. 큐가 차면 거절하고 정기 배치에 맡김
        this.executor = new ThreadPoolExecutor(1, 1, 0L, TimeUnit.MILLISECONDS,
                new ArrayBlockingQueue<>(Math.max(1, properties.onDemandQueueCapacity())), runnable -> {
                    Thread thread = new Thread(runnable, "artist-media-on-demand");
                    thread.setDaemon(true);
                    return thread;
                });
    }

    // 수집이 큐에 있거나 진행 중이면 true. 화면은 true일 때만 잠시 뒤 다시 조회
    public boolean request(Artist artist) {
        if (!properties.onDemandEnabled() || !syncService.canCollect() || !syncService.needsCollection(artist)) {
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
            log.debug("아티스트 사진 즉시 수집 큐가 가득 차 정기 배치로 넘깁니다.");
            return false;
        }
    }

    private void collect(Long artistId) {
        try {
            syncService.syncArtist(artistId);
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
