package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.DigPoolProperties;
import io.github.haengguk.wavespace.models.RatingScale;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;

// 디깅 시드를 새벽 배치를 기다리지 않고 수집. 요청 스레드는 큐에 넣고 바로 응답.
// 외부 API를 한 줄로 부르므로 작업자는 하나. 사용자가 기다리는 앞줄(아티스트 화면에서 시작한 디깅)을 먼저 처리하고,
// 아무도 기다리지 않는 뒷줄(높은 평가·담기)은 최근 것부터 처리하다 앞줄이 오면 비켜 줌.
// 앞줄 하나가 1~2분 걸려 그동안 뒷사람이 카드를 한 장도 못 받으므로, 첫 카드에 필요한 대표곡만 다른 작업자가 먼저 모은 뒤
// 앞줄로 넘김. iTunes 호출 간격은 두 작업자가 같은 호출기로 지킴
@Slf4j
@Service
public class ArtistDigTrackOnDemandService {

    // 쿨다운 기록이 끝없이 늘지 않도록 정리를 시작하는 크기
    private static final int COOLDOWN_PRUNE_SIZE = 10_000;

    private record Task(Long itunesArtistId, String artistName, List<Long> neighborArtistIds) {
    }

    private final ArtistDigTrackSyncService syncService;
    private final DigPoolProperties properties;
    private final ExecutorService worker = singleThread("artist-dig-on-demand");
    private final ExecutorService firstTracksWorker = singleThread("artist-dig-first-tracks");
    private final Object lock = new Object();
    // 첫 카드 준비를 기다리거나 준비 중인 작업. 들어온 순서대로 처리하고, 끝날 때까지 맨 앞에 남겨 둠
    private final Deque<Task> preparing = new ArrayDeque<>();
    // 들어온 순서대로 처리
    private final Deque<Task> front = new ArrayDeque<>();
    // 맨 뒤가 가장 최근. 맨 뒤부터 처리하고 넘치면 맨 앞을 버림
    private final Deque<Task> background = new ArrayDeque<>();
    private Long running;
    private boolean runningFront;
    // 뒷줄은 레이블을 건너뛰어 앞줄이 할 일이 남으므로 요청 시각을 따로 기록
    private final Map<Long, Instant> frontRequested = new HashMap<>();
    private final Map<Long, Instant> backgroundRequested = new HashMap<>();

    public ArtistDigTrackOnDemandService(ArtistDigTrackSyncService syncService, DigPoolProperties properties) {
        this.syncService = syncService;
        this.properties = properties;
    }

    private static ExecutorService singleThread(String name) {
        return Executors.newSingleThreadExecutor(runnable -> {
            Thread thread = new Thread(runnable, name);
            thread.setDaemon(true);
            return thread;
        });
    }

    // 리뷰 저장 뒤 호출. 4.0점 미만이거나 아티스트를 모르면 무시. 큐에 넣었으면 true
    public boolean requestForRating(Long itunesArtistId, String artistName, BigDecimal rating) {
        if (rating == null || RatingScale.toHalf(rating) < ArtistDigTrackSyncService.SEED_MIN_RATING_HALF) {
            return false;
        }
        return requestInBackground(itunesArtistId, artistName);
    }

    // 뒷줄. 어느 줄에서든 쿨다운 안에 요청했으면 무시. 기다리던 아티스트를 다시 요청하면 가장 최근으로 옮김
    public boolean requestInBackground(Long itunesArtistId, String artistName) {
        if (!properties.onDemandEnabled() || itunesArtistId == null) {
            return false;
        }
        Instant now = Instant.now();
        synchronized (lock) {
            if (itunesArtistId.equals(running) || waitingInFront(itunesArtistId)) {
                return true;
            }
            Optional<Task> queued = find(background, itunesArtistId);
            if (queued.isPresent()) {
                background.remove(queued.get());
                background.addLast(queued.get());
                return true;
            }
            if (coolingDown(backgroundRequested, itunesArtistId, now)
                    || coolingDown(frontRequested, itunesArtistId, now)) {
                return false;
            }
            if (background.size() >= Math.max(1, properties.backgroundCapacity())) {
                // 요청 기록을 남겨 두면 수집하지 않은 아티스트의 다음 요청이 막힘
                backgroundRequested.remove(background.pollFirst().itunesArtistId());
                log.debug("디깅 대표곡 즉시 수집 큐가 가득 차 가장 오래된 아티스트를 새벽 배치로 넘깁니다.");
            }
            background.addLast(new Task(itunesArtistId, artistName, List.of()));
            record(backgroundRequested, itunesArtistId, now);
            startNext();
            return true;
        }
    }

    public boolean request(Long itunesArtistId, String artistName) {
        return request(itunesArtistId, artistName, List.of());
    }

    // 앞줄. 같은 아티스트는 앞줄끼리 쿨다운 안에 한 번만. 수집이 큐에 있거나 진행 중이면 true.
    // neighborArtistIds는 아티스트 시드 디깅의 대체 출처로 고른 아티스트(artists.id)이고 대표곡을 이어서 모음
    public boolean request(Long itunesArtistId, String artistName, List<Long> neighborArtistIds) {
        if (!properties.onDemandEnabled() || itunesArtistId == null) {
            return false;
        }
        Instant now = Instant.now();
        synchronized (lock) {
            boolean collecting = itunesArtistId.equals(running);
            if ((collecting && runningFront) || waitingInFront(itunesArtistId)) {
                return true;
            }
            // 뒷줄이 같은 아티스트를 처리하는 중이어도 앞줄에 넣음. 하던 작업이 기본 간격으로 서두르다 비켜 주고,
            // 앞줄이 남은 단계와 뒷줄이 건너뛴 레이블을 이어서 모음
            Optional<Task> queued = find(background, itunesArtistId);
            if (queued.isPresent()) {
                background.remove(queued.get());
            } else {
                if (coolingDown(frontRequested, itunesArtistId, now)) {
                    return collecting;
                }
                if (preparing.size() + front.size() >= Math.max(1, properties.onDemandQueueCapacity())) {
                    log.debug("디깅 대표곡 즉시 수집 큐가 가득 차 새벽 배치로 넘깁니다.");
                    return collecting;
                }
            }
            Task task = new Task(itunesArtistId, artistName, List.copyOf(neighborArtistIds));
            record(frontRequested, itunesArtistId, now);
            if (collecting) {
                // 뒷줄이 같은 아티스트의 대표곡부터 모으는 중이라 겹쳐 모으지 않음
                front.addLast(task);
            } else {
                preparing.addLast(task);
                execute(firstTracksWorker, this::prepareFirst);
            }
            return true;
        }
    }

    private boolean waitingInFront(Long itunesArtistId) {
        return find(preparing, itunesArtistId).isPresent() || find(front, itunesArtistId).isPresent();
    }

    private boolean frontWaiting() {
        synchronized (lock) {
            return !preparing.isEmpty() || !front.isEmpty();
        }
    }

    private static Optional<Task> find(Deque<Task> line, Long itunesArtistId) {
        return line.stream().filter(task -> task.itunesArtistId().equals(itunesArtistId)).findFirst();
    }

    // 종료 중이면 남은 일은 새벽 배치 몫
    private static boolean execute(ExecutorService executor, Runnable job) {
        try {
            executor.execute(job);
            return true;
        } catch (RejectedExecutionException e) {
            return false;
        }
    }

    // 실패해도 앞줄이 처음부터 다시 모으므로 그대로 넘김
    private void prepareFirst() {
        Task task;
        synchronized (lock) {
            task = preparing.peekFirst();
        }
        try {
            syncService.collectFirstTracks(task.itunesArtistId(), task.artistName());
        } catch (RuntimeException e) {
            log.warn("디깅 첫 카드용 대표곡 수집 실패: {}", e.getClass().getSimpleName());
        } finally {
            synchronized (lock) {
                front.addLast(preparing.pollFirst());
                startNext();
            }
        }
    }

    // 작업자가 쉬고 있으면 다음 하나를 맡김. lock을 쥔 채 호출.
    // 뒷줄은 시작하면 1~2분 비켜 주지 못할 수 있어, 곧 앞줄로 넘어올 작업이 있으면 시작하지 않고 기다림
    private void startNext() {
        if (running != null) {
            return;
        }
        boolean fromFront = !front.isEmpty();
        if (!fromFront && (background.isEmpty() || !preparing.isEmpty())) {
            return;
        }
        Task task = fromFront ? front.pollFirst() : background.pollLast();
        running = task.itunesArtistId();
        runningFront = fromFront;
        if (!execute(worker, () -> run(task, fromFront))) {
            running = null;
        }
    }

    private void run(Task task, boolean fromFront) {
        boolean yielded = false;
        try {
            if (fromFront) {
                collect(task);
            } else {
                yielded = syncService.collectInBackground(task.itunesArtistId(), task.artistName(),
                        this::frontWaiting);
            }
        } catch (RuntimeException e) {
            log.warn("디깅 대표곡 즉시 수집 실패: {}", e.getClass().getSimpleName());
        } finally {
            synchronized (lock) {
                running = null;
                // 비켜 준 작업은 쿨다운과 관계없이 앞줄이 빈 뒤 가장 먼저 이어 감. 같은 아티스트를 앞줄이 맡았으면 다시 넣지 않음
                if (yielded && !waitingInFront(task.itunesArtistId())) {
                    background.addLast(task);
                }
                startNext();
            }
        }
    }

    private void collect(Task task) {
        if (task.neighborArtistIds().isEmpty()) {
            syncService.collectForSeed(task.itunesArtistId(), task.artistName());
        } else {
            syncService.collectForSeed(task.itunesArtistId(), task.artistName(), task.neighborArtistIds());
        }
    }

    private boolean coolingDown(Map<Long, Instant> requested, Long itunesArtistId, Instant now) {
        Instant last = requested.get(itunesArtistId);
        return last != null && Duration.between(last, now).compareTo(properties.onDemandCooldown()) < 0;
    }

    private void record(Map<Long, Instant> requested, Long itunesArtistId, Instant now) {
        if (requested.size() >= COOLDOWN_PRUNE_SIZE) {
            Instant expired = now.minus(properties.onDemandCooldown());
            requested.values().removeIf(at -> at.isBefore(expired));
        }
        requested.put(itunesArtistId, now);
    }

    @PreDestroy
    void shutdown() {
        firstTracksWorker.shutdownNow();
        worker.shutdownNow();
    }
}
