package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.function.Supplier;

// 예약·수동 실행을 job_runs에 남김. 다른 서버가 같은 작업을 돌리고 있으면 건너뛰고,
// 그 밖의 이유로 기록이 실패하면 작업은 막지 않음
@Slf4j
@Component
public class JobRunRecorder {

    private static final String TAKEN = "다른 실행이 이미 처리해 건너뜀";

    private final JobRunWriter writer;
    private final JobRunHeartbeat heartbeat;

    public JobRunRecorder(JobRunWriter writer, JobRunHeartbeat heartbeat) {
        this.writer = writer;
        this.heartbeat = heartbeat;
    }

    // 건너뛴 실행은 행을 남기지 않음. 늦게 온 건너뜀이 실제 결과 대신 마지막 실행으로 보이는 것 방지
    public JobOutcome run(Job job, JobTrigger trigger, Long triggeredBy, Supplier<JobOutcome> body) {
        Long runId = null;
        try {
            Optional<Long> started = writer.start(job, trigger, triggeredBy);
            if (started.isEmpty()) {
                log.info("{} {}", job.label(), TAKEN);
                return JobOutcome.skipped(TAKEN);
            }
            runId = started.get();
        } catch (RuntimeException e) {
            log.error("{} 실행 기록 시작 실패, 기록 없이 실행: {}", job.label(), e.getClass().getSimpleName());
        }
        return execute(job, runId, body);
    }

    // 시작 행이 이미 있는 실행(수동 실행)의 본문과 결과 반영
    public JobOutcome execute(Job job, Long runId, Supplier<JobOutcome> body) {
        if (runId == null) {
            return outcomeOf(job, body);
        }
        heartbeat.track(runId);
        try {
            JobOutcome outcome = outcomeOf(job, body);
            finish(job, runId, outcome);
            return outcome;
        } finally {
            heartbeat.untrack(runId);
        }
    }

    private JobOutcome outcomeOf(Job job, Supplier<JobOutcome> body) {
        try {
            return body.get();
        } catch (RuntimeException e) {
            log.error("{} 실행 중 예상하지 못한 오류: {}", job.label(), e.getClass().getSimpleName());
            return JobOutcome.failed(e);
        }
    }

    private void finish(Job job, Long runId, JobOutcome outcome) {
        try {
            writer.finish(runId, outcome);
        } catch (RuntimeException e) {
            log.error("{} 실행 결과 기록 실패: {}", job.label(), e.getClass().getSimpleName());
        }
    }

    // 배포 중에는 이전 버전이 아직 작업을 돌리고 있을 수 있어 만료된 실행만 닫음
    @EventListener(ApplicationReadyEvent.class)
    public void closeAbandonedRuns() {
        try {
            int closed = writer.closeAbandoned();
            if (closed > 0) {
                log.warn("서버 재시작으로 중단된 작업 실행 {}건을 실패로 닫음", closed);
            }
        } catch (RuntimeException e) {
            log.error("중단된 작업 실행 정리 실패: {}", e.getClass().getSimpleName());
        }
    }
}
