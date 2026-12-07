package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.function.Supplier;

// 예약·수동 실행을 job_runs에 남김. 기록이 실패해도 작업 자체는 막지 않음
@Slf4j
@Component
public class JobRunRecorder {

    public static final String RESTART_SUMMARY = "서버 재시작으로 중단";

    private final JobRunWriter writer;

    public JobRunRecorder(JobRunWriter writer) {
        this.writer = writer;
    }

    public JobOutcome run(Job job, JobTrigger trigger, Long triggeredBy, Supplier<JobOutcome> body) {
        Long runId = null;
        try {
            runId = writer.start(job, trigger, triggeredBy).getId();
        } catch (RuntimeException e) {
            log.error("{} 실행 기록 시작 실패, 기록 없이 실행: {}", job.label(), e.getClass().getSimpleName());
        }
        return execute(job, runId, body);
    }

    // 시작 행이 이미 있는 실행(수동 실행)의 본문과 결과 반영
    public JobOutcome execute(Job job, Long runId, Supplier<JobOutcome> body) {
        JobOutcome outcome;
        try {
            outcome = body.get();
        } catch (RuntimeException e) {
            log.error("{} 실행 중 예상하지 못한 오류: {}", job.label(), e.getClass().getSimpleName());
            outcome = JobOutcome.failed(e);
        }
        if (runId != null) {
            try {
                writer.finish(runId, outcome);
            } catch (RuntimeException e) {
                log.error("{} 실행 결과 기록 실패: {}", job.label(), e.getClass().getSimpleName());
            }
        }
        return outcome;
    }

    // 백엔드 인스턴스는 하나라는 전제. 시작 시점에 남은 RUNNING은 이전 프로세스가 끝내지 못한 실행
    @EventListener(ApplicationReadyEvent.class)
    public void closeAbandonedRuns() {
        try {
            int closed = writer.closeRunning(RESTART_SUMMARY);
            if (closed > 0) {
                log.warn("서버 재시작으로 중단된 작업 실행 {}건을 실패로 닫음", closed);
            }
        } catch (RuntimeException e) {
            log.error("중단된 작업 실행 정리 실패: {}", e.getClass().getSimpleName());
        }
    }
}
