package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.models.AdminAuditTargetType;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobRun;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.JobRunRepository;
import io.github.haengguk.wavespace.services.AdminAuditLogger;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Map;

// 작업 본문의 트랜잭션과 분리된 짧은 트랜잭션들. 시작 행이 먼저 커밋되어 실행 중에도 화면에 보임
@Component
public class JobRunWriter {

    private final JobRunRepository repository;
    private final AdminAuditLogger auditLogger;
    private final Clock clock;

    public JobRunWriter(JobRunRepository repository, AdminAuditLogger auditLogger, Clock clock) {
        this.repository = repository;
        this.auditLogger = auditLogger;
        this.clock = clock;
    }

    @Transactional
    public JobRun start(Job job, JobTrigger trigger, Long triggeredBy) {
        return repository.save(new JobRun(job, trigger, triggeredBy, now()));
    }

    // 수동 실행은 시작 행과 관리 기록을 함께 남김
    @Transactional
    public JobRun startManual(User admin, Job job) {
        JobRun run = repository.save(new JobRun(job, JobTrigger.MANUAL, admin.getId(), now()));
        auditLogger.record(admin, AdminAuditAction.JOB_RUN, AdminAuditTargetType.JOB_RUN, run.getId(), null, null,
                Map.of("job", job.name()));
        return run;
    }

    @Transactional
    public void finish(Long runId, JobOutcome outcome) {
        repository.findById(runId).ifPresent(run -> run.finish(outcome.status(), outcome.summary(),
                outcome.result(), outcome.error(), now()));
    }

    @Transactional
    public int closeRunning(String summary) {
        return repository.closeRunning(now(), summary);
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }
}
