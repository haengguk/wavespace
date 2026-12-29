package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.models.AdminAuditTargetType;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.JobRunLeaseRepository;
import io.github.haengguk.wavespace.repositories.JobRunLeaseRepository.NewRun;
import io.github.haengguk.wavespace.repositories.JobRunRepository;
import io.github.haengguk.wavespace.services.AdminAuditLogger;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

// 작업 본문의 트랜잭션과 분리된 짧은 트랜잭션들. 시작 행이 먼저 커밋되어 실행 중에도 화면에 보임
@Component
public class JobRunWriter {

    public static final String RESTART_SUMMARY = "서버 재시작으로 중단";

    // 서버가 죽었을 때 다른 서버가 그 작업을 다시 잡을 수 있기까지의 시간. 도는 동안에는 JobRunHeartbeat가 늘림
    static final Duration LEASE = Duration.ofMinutes(2);

    private static final int REVISION_LENGTH = 12;

    private final JobRunRepository repository;
    private final JobRunLeaseRepository leaseRepository;
    private final JobSchedules schedules;
    private final AdminAuditLogger auditLogger;
    private final Clock clock;
    // 어느 버전의 어느 서버가 돌렸는지 확인하는 값. 컨테이너를 다시 띄우면 달라짐
    private final String runner;

    public JobRunWriter(JobRunRepository repository, JobRunLeaseRepository leaseRepository, JobSchedules schedules,
            AdminAuditLogger auditLogger, Clock clock, @Value("${info.revision:unknown}") String revision) {
        this.repository = repository;
        this.leaseRepository = leaseRepository;
        this.schedules = schedules;
        this.auditLogger = auditLogger;
        this.clock = clock;
        this.runner = revision.substring(0, Math.min(revision.length(), REVISION_LENGTH)) + "-"
                + UUID.randomUUID().toString().substring(0, 8);
    }

    // 다른 서버가 같은 작업을 돌리고 있거나 같은 예약을 이미 돌렸으면 빈 값
    @Transactional
    public Optional<Long> start(Job job, JobTrigger trigger, Long triggeredBy) {
        LocalDateTime now = now();
        leaseRepository.closeExpired(now, RESTART_SUMMARY);
        LocalDateTime scheduledFor = trigger == JobTrigger.SCHEDULE ? schedules.of(job).firedAt(now) : null;
        return leaseRepository.insertRunning(new NewRun(job, trigger, triggeredBy, scheduledFor, runner, now,
                now.plus(LEASE)));
    }

    // 수동 실행은 시작 행과 관리 기록을 함께 남김
    @Transactional
    public Optional<Long> startManual(User admin, Job job) {
        Optional<Long> runId = start(job, JobTrigger.MANUAL, admin.getId());
        runId.ifPresent(id -> auditLogger.record(admin, AdminAuditAction.JOB_RUN, AdminAuditTargetType.JOB_RUN, id,
                null, null, Map.of("job", job.name())));
        return runId;
    }

    @Transactional
    public void finish(Long runId, JobOutcome outcome) {
        repository.findById(runId).ifPresent(run -> run.finish(outcome.status(), outcome.summary(),
                outcome.result(), outcome.error(), now()));
    }

    @Transactional
    public void renew(Collection<Long> runIds) {
        if (!runIds.isEmpty()) {
            leaseRepository.renew(runIds, now().plus(LEASE));
        }
    }

    @Transactional
    public int closeExpired() {
        return leaseRepository.closeExpired(now(), RESTART_SUMMARY);
    }

    // 서버가 뜰 때 한 번. 만료 시각이 없는 실행은 잠금을 쓰기 전 버전이 남긴 것이라 함께 닫음
    @Transactional
    public int closeAbandoned() {
        LocalDateTime now = now();
        return leaseRepository.closeExpired(now, RESTART_SUMMARY)
                + leaseRepository.closeWithoutLease(now, RESTART_SUMMARY);
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
    }
}
