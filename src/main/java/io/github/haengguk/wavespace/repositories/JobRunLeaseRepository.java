package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Optional;

// 작업 실행을 한 서버만 잡도록 하는 시작 행과 만료 시각.
// 잠금에 쓰는 열은 JobRun 엔티티에 두지 않아 결과를 저장할 때 예전 만료 시각으로 덮이지 않음
@Repository
public class JobRunLeaseRepository {

    // scheduledFor는 울린 예약 시각이고 수동 실행은 null
    public record NewRun(Job job, JobTrigger trigger, Long triggeredBy, LocalDateTime scheduledFor, String runner,
            LocalDateTime startedAt, LocalDateTime leaseExpiresAt) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public JobRunLeaseRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // 같은 작업이 실행 중이거나 같은 예약 시각의 실행이 이미 있으면 빈 값
    public Optional<Long> insertRunning(NewRun run) {
        return jdbc.queryForList("""
                INSERT INTO job_runs (job, trigger, triggered_by, status, started_at, runner, lease_expires_at,
                                      scheduled_for)
                VALUES (:job, :trigger, :triggeredBy, 'RUNNING', :startedAt, :runner, :leaseExpiresAt, :scheduledFor)
                ON CONFLICT DO NOTHING
                RETURNING id
                """, new MapSqlParameterSource()
                .addValue("job", run.job().name())
                .addValue("trigger", run.trigger().name())
                .addValue("triggeredBy", run.triggeredBy())
                .addValue("startedAt", run.startedAt())
                .addValue("runner", run.runner())
                .addValue("leaseExpiresAt", run.leaseExpiresAt())
                .addValue("scheduledFor", run.scheduledFor()), Long.class).stream().findFirst();
    }

    public int renew(Collection<Long> runIds, LocalDateTime leaseExpiresAt) {
        return jdbc.update("UPDATE job_runs SET lease_expires_at = :until WHERE id IN (:runIds) AND status = 'RUNNING'",
                new MapSqlParameterSource("until", leaseExpiresAt).addValue("runIds", runIds));
    }

    public int closeExpired(LocalDateTime now, String summary) {
        return close("lease_expires_at < :now", now, summary);
    }

    // 만료 시각이 없는 행은 잠금을 쓰기 전 버전이 남긴 것
    public int closeWithoutLease(LocalDateTime now, String summary) {
        return close("lease_expires_at IS NULL", now, summary);
    }

    private int close(String condition, LocalDateTime now, String summary) {
        return jdbc.update("UPDATE job_runs SET status = 'FAILED', finished_at = :now, summary = :summary "
                        + "WHERE status = 'RUNNING' AND " + condition,
                new MapSqlParameterSource("now", now).addValue("summary", summary));
    }
}
