package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.ArtistMediaProperties;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.services.catalog.ArtistImageSyncService.RestOfSync;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;

// 아티스트 화면을 처음 연 순간 그 아티스트의 사진을 정기 배치를 기다리지 않고 수집.
// 요청 스레드는 큐에 넣기만 하고 바로 응답. 외부 API 간격은 배치와 같은 호출기를 공유해 지킴.
// 작업자는 하나이고, 사용자가 직접 연 아티스트를 비슷한 아티스트·선행 수집보다 먼저 처리.
// 배경 작업은 사진(1차)을 저장한 뒤 직접 방문이 기다리고 있으면 남은 2차 작업을 뒷 줄 맨 뒤로 미룸
@Slf4j
@Service
public class ArtistImageOnDemandService {

    // 쿨다운 기록이 끝없이 늘지 않도록 정리를 시작하는 크기
    private static final int COOLDOWN_PRUNE_SIZE = 10_000;

    private final ArtistImageSyncService syncService;
    private final ArtistMediaProperties properties;
    // 작업자 한 줄. 넣을 때마다 "다음 하나 처리" 차례를 하나씩 쌓고, 차례가 오면 우선순위 큐에서 꺼냄
    private final ExecutorService worker;
    private final Object lock = new Object();
    // 직접 방문한 아티스트(먼저 넣은 순서)와 비슷한 아티스트·선행 수집 아티스트
    private final Deque<Task> visits = new ArrayDeque<>();
    private final Deque<Task> background = new ArrayDeque<>();
    private Long running;
    private final Map<Long, Instant> lastRequested = new HashMap<>();

    public ArtistImageOnDemandService(ArtistImageSyncService syncService, ArtistMediaProperties properties) {
        this.syncService = syncService;
        this.properties = properties;
        this.worker = Executors.newSingleThreadExecutor(runnable -> {
            Thread thread = new Thread(runnable, "artist-media-on-demand");
            thread.setDaemon(true);
            return thread;
        });
    }

    // rest가 있으면 1차 저장을 마치고 미뤄 둔 2차 작업
    private record Task(Long artistId, RestOfSync rest) {
    }

    private enum Kind {
        // 사용자가 아티스트 화면을 연 경우. 큐 맨 앞 줄
        VISIT,
        // 아티스트 화면에 함께 보일 비슷한 아티스트
        LINKED,
        // 곡·앨범 상세에서 미리 모으는 경우. 큐가 비어 있을 때만
        PREFETCH
    }

    // 사용자가 연 아티스트. 수집이 큐에 있거나 진행 중이면 true이고, 화면은 true일 때만 잠시 뒤 다시 조회.
    // 이미 뒤쪽 줄에 있으면 앞 줄로 옮김
    public boolean request(Artist artist) {
        return enqueue(artist, Kind.VISIT);
    }

    // 아티스트 화면에 함께 보일 비슷한 아티스트. 직접 방문보다 뒤에 처리
    public boolean requestLinked(Artist artist) {
        return enqueue(artist, Kind.LINKED);
    }

    // 곡·앨범 상세에서 아티스트 화면을 열기 전에 미리 수집. 기다리는 작업이 하나라도 있으면 넣지 않음
    public boolean prefetch(Artist artist) {
        return enqueue(artist, Kind.PREFETCH);
    }

    private boolean enqueue(Artist artist, Kind kind) {
        if (!properties.onDemandEnabled() || !syncService.canCollect() || !syncService.needsCollection(artist)) {
            return false;
        }
        Long artistId = artist.getId();
        Instant now = Instant.now();
        synchronized (lock) {
            if (artistId.equals(running) || find(visits, artistId).isPresent()) {
                return true;
            }
            Optional<Task> queued = find(background, artistId);
            if (queued.isPresent()) {
                if (kind == Kind.VISIT) {
                    background.remove(queued.get());
                    visits.addLast(queued.get());
                }
                return true;
            }
            if (kind == Kind.PREFETCH && waiting() > 0) {
                return false;
            }
            Instant last = lastRequested.get(artistId);
            if (last != null && Duration.between(last, now).compareTo(properties.onDemandCooldown()) < 0) {
                return false;
            }
            if (waiting() >= Math.max(1, properties.onDemandQueueCapacity()) && !makeRoomFor(kind)) {
                log.debug("아티스트 사진 즉시 수집 큐가 가득 차 정기 배치로 넘깁니다.");
                return false;
            }
            try {
                worker.execute(this::runNext);
            } catch (RejectedExecutionException e) {
                return false;
            }
            pruneCooldowns(now);
            lastRequested.put(artistId, now);
            (kind == Kind.VISIT ? visits : background).addLast(new Task(artistId, null));
            return true;
        }
    }

    // 큐가 가득 찼을 때 직접 방문은 가장 늦게 들어온 배경 작업을 정기 배치로 넘기고 자리 확보.
    // 넘긴 작업의 처리 차례는 남지만 꺼낼 아티스트가 없어 그냥 지나감
    private boolean makeRoomFor(Kind kind) {
        if (kind != Kind.VISIT || background.isEmpty()) {
            return false;
        }
        lastRequested.remove(background.pollLast().artistId());
        return true;
    }

    private static Optional<Task> find(Deque<Task> line, Long artistId) {
        return line.stream().filter(task -> task.artistId().equals(artistId)).findFirst();
    }

    private int waiting() {
        return visits.size() + background.size();
    }

    private void runNext() {
        Task task;
        boolean visit;
        synchronized (lock) {
            visit = !visits.isEmpty();
            task = visit ? visits.pollFirst() : background.pollFirst();
            if (task == null) {
                return;
            }
            running = task.artistId();
        }
        try {
            if (task.rest() != null) {
                syncService.syncRest(task.rest());
                return;
            }
            Optional<RestOfSync> rest = syncService.syncFirst(task.artistId());
            if (rest.isPresent() && (visit || !deferredForVisit(rest.get()))) {
                syncService.syncRest(rest.get());
            }
        } finally {
            synchronized (lock) {
                running = null;
            }
        }
    }

    // 배경 작업의 사진은 이미 저장했으니 기다리는 직접 방문이 있으면 2차를 뒤로 미룸. 미룬 동안도 수집 중으로 응답
    private boolean deferredForVisit(RestOfSync rest) {
        synchronized (lock) {
            if (visits.isEmpty()) {
                return false;
            }
            try {
                worker.execute(this::runNext);
            } catch (RejectedExecutionException e) {
                return false;
            }
            background.addLast(new Task(rest.artistId(), rest));
            return true;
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
        worker.shutdownNow();
    }
}
