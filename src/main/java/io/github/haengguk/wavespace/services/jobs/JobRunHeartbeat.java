package io.github.haengguk.wavespace.services.jobs;

import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

// 이 서버가 돌리는 작업의 만료 시각을 늘리고, 만료된 실행(서버가 죽어 남은 기록)을 닫음.
// 예약 스레드는 하나라 긴 작업이 도는 동안에도 갱신되도록 전용 스레드 사용
@Slf4j
@Component
public class JobRunHeartbeat {

    // 한두 번 실패해도 만료되지 않도록 JobRunWriter.LEASE의 4분의 1
    private static final long INTERVAL_SECONDS = JobRunWriter.LEASE.toSeconds() / 4;

    private final JobRunWriter writer;
    private final Set<Long> running = ConcurrentHashMap.newKeySet();
    private final ScheduledExecutorService executor = Executors.newSingleThreadScheduledExecutor(task -> {
        Thread thread = new Thread(task, "job-heartbeat");
        thread.setDaemon(true);
        return thread;
    });

    public JobRunHeartbeat(JobRunWriter writer) {
        this.writer = writer;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        executor.scheduleWithFixedDelay(this::beat, INTERVAL_SECONDS, INTERVAL_SECONDS, TimeUnit.SECONDS);
    }

    @PreDestroy
    void stop() {
        executor.shutdownNow();
    }

    void track(Long runId) {
        running.add(runId);
    }

    void untrack(Long runId) {
        running.remove(runId);
    }

    // 늘리기가 먼저. DB가 잠깐 끊겼다 돌아온 뒤 자기 실행을 만료로 닫는 것 방지
    void beat() {
        try {
            writer.renew(Set.copyOf(running));
            int closed = writer.closeExpired();
            if (closed > 0) {
                log.warn("서버가 중단돼 끝나지 못한 작업 실행 {}건을 실패로 닫음", closed);
            }
        } catch (RuntimeException e) {
            log.error("작업 실행 만료 시각 갱신 실패: {}", e.getClass().getSimpleName());
        }
    }
}
