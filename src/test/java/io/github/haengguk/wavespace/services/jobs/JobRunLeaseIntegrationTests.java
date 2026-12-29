package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.config.AutowireCapableBeanFactory;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

// 배포 중 두 버전이 함께 떠 있는 상황. 서버 하나는 기록기·잠금 기록·갱신 한 벌이고 DB만 같이 씀
@PostgreSqlIntegrationTest
class JobRunLeaseIntegrationTests {

    private record Server(JobRunWriter writer, JobRunHeartbeat heartbeat, JobRunRecorder recorder) {
    }

    @Autowired
    private AutowireCapableBeanFactory beanFactory;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private Clock clock;

    private Server blue;
    private Server green;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM job_runs");
        blue = server();
        green = server();
    }

    @AfterEach
    void tearDown() {
        blue.heartbeat().stop();
        green.heartbeat().stop();
        jdbc.update("DELETE FROM job_runs");
        jdbc.update("DELETE FROM admin_audit_logs");
    }

    @Test
    void 두_서버가_같은_예약을_동시에_시작하면_하나만_돈다() throws Exception {
        CyclicBarrier together = new CyclicBarrier(2);
        CountDownLatch otherSkipped = new CountDownLatch(1);
        AtomicInteger bodies = new AtomicInteger();
        ExecutorService threads = Executors.newFixedThreadPool(2);
        try {
            List<Future<JobOutcome>> outcomes = List.of(blue, green).stream().map(server -> threads.submit(() -> {
                together.await(10, TimeUnit.SECONDS);
                JobOutcome outcome = server.recorder().run(Job.CATALOG_EXPAND, JobTrigger.SCHEDULE, null, () -> {
                    bodies.incrementAndGet();
                    await(otherSkipped);
                    return success();
                });
                if (outcome.status() == JobRunStatus.SKIPPED) {
                    otherSkipped.countDown();
                }
                return outcome;
            })).toList();

            assertThat(List.of(outcomes.get(0).get(20, TimeUnit.SECONDS).status(),
                    outcomes.get(1).get(20, TimeUnit.SECONDS).status()))
                    .containsExactlyInAnyOrder(JobRunStatus.SUCCEEDED, JobRunStatus.SKIPPED);
        } finally {
            threads.shutdownNow();
        }
        assertThat(bodies).hasValue(1);
        assertThat(statuses()).containsExactly("SUCCEEDED");
    }

    @Test
    void 금방_끝난_예약도_다른_서버가_다시_돌리지_않는다() {
        AtomicInteger bodies = new AtomicInteger();

        for (Server server : List.of(blue, green)) {
            server.recorder().run(Job.REFRESH_TOKEN_CLEANUP, JobTrigger.SCHEDULE, null, () -> {
                bodies.incrementAndGet();
                return success();
            });
        }

        assertThat(bodies).hasValue(1);
        assertThat(statuses()).containsExactly("SUCCEEDED");
        // 수동 실행은 예약 시각과 무관
        assertThat(green.writer().start(Job.REFRESH_TOKEN_CLEANUP, JobTrigger.MANUAL, null)).isPresent();
    }

    @Test
    void 새_서버가_떠도_다른_서버가_돌리는_기록은_닫히지_않는다() {
        JobOutcome outcome = blue.recorder().run(Job.WEEKLY_DIG, JobTrigger.SCHEDULE, null, () -> {
            green.recorder().closeAbandonedRuns();
            green.heartbeat().beat();
            assertThat(statuses()).containsExactly("RUNNING");
            return success();
        });

        assertThat(outcome.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(statuses()).containsExactly("SUCCEEDED");
    }

    @Test
    void 죽은_서버의_기록은_만료된_뒤_닫히고_다음_실행이_된다() {
        Long dead = blue.writer().start(Job.CHART_SYNC, JobTrigger.MANUAL, null).orElseThrow();
        assertThat(green.writer().start(Job.CHART_SYNC, JobTrigger.MANUAL, null)).isEmpty();

        expire(dead);

        Long next = green.writer().start(Job.CHART_SYNC, JobTrigger.MANUAL, null).orElseThrow();
        Map<String, Object> closed = jdbc.queryForMap("SELECT status, summary, finished_at IS NOT NULL AS finished "
                + "FROM job_runs WHERE id = ?", dead);
        assertThat(closed).containsEntry("status", "FAILED").containsEntry("summary", JobRunWriter.RESTART_SUMMARY)
                .containsEntry("finished", true);
        assertThat(status(next)).isEqualTo("RUNNING");
    }

    @Test
    void 도는_동안에는_만료_시각을_늘리고_끝나면_멈춘다() {
        blue.recorder().run(Job.CATALOG_REVALIDATE, JobTrigger.SCHEDULE, null, () -> {
            Long runId = jdbc.queryForObject("SELECT id FROM job_runs", Long.class);
            expire(runId);
            // 늘리기가 닫기보다 먼저라 만료 직전에 멈췄던 자기 실행을 닫지 않음
            blue.heartbeat().beat();
            assertThat(status(runId)).isEqualTo("RUNNING");
            assertThat(leaseExpiresAt(runId)).isAfter(LocalDateTime.now(clock).plusSeconds(60));
            return success();
        });

        LocalDateTime finishedLease = leaseExpiresAt(jdbc.queryForObject("SELECT id FROM job_runs", Long.class));
        blue.heartbeat().beat();
        assertThat(leaseExpiresAt(jdbc.queryForObject("SELECT id FROM job_runs", Long.class))).isEqualTo(finishedLease);
    }

    @Test
    void 만료된_실행은_다음_예약을_기다리지_않고_주기적으로_닫는다() {
        Long dead = blue.writer().start(Job.RELEASE_SYNC, JobTrigger.MANUAL, null).orElseThrow();
        expire(dead);

        green.heartbeat().beat();

        assertThat(status(dead)).isEqualTo("FAILED");
    }

    @Test
    void 다른_서버가_돌리는_작업의_수동_실행은_관리_기록도_남기지_않는다() {
        User admin = userRepository.save(new User("leaseboss" + System.nanoTime(), "encoded"));
        blue.writer().start(Job.CONCERT_SYNC, JobTrigger.SCHEDULE, null).orElseThrow();

        assertThat(green.writer().startManual(admin, Job.CONCERT_SYNC)).isEmpty();

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs", Long.class)).isZero();
    }

    @Test
    void 실행_기록에는_어느_서버가_돌렸는지_남는다() {
        blue.writer().start(Job.CHART_SYNC, JobTrigger.MANUAL, null);
        green.writer().start(Job.RELEASE_SYNC, JobTrigger.MANUAL, null);

        assertThat(jdbc.queryForList("SELECT DISTINCT runner FROM job_runs", String.class)).hasSize(2)
                .allSatisfy(runner -> assertThat(runner).isNotBlank());
    }

    // 트랜잭션 프록시까지 갖춘 별도 인스턴스. 실행한 서버 구분값도 새로 생김
    private Server server() {
        JobRunWriter writer = beanFactory.createBean(JobRunWriter.class);
        JobRunHeartbeat heartbeat = new JobRunHeartbeat(writer);
        return new Server(writer, heartbeat, new JobRunRecorder(writer, heartbeat));
    }

    private void expire(Long runId) {
        jdbc.update("UPDATE job_runs SET lease_expires_at = ? WHERE id = ?",
                LocalDateTime.now(clock).minusSeconds(1), runId);
    }

    private LocalDateTime leaseExpiresAt(Long runId) {
        return jdbc.queryForObject("SELECT lease_expires_at FROM job_runs WHERE id = ?", LocalDateTime.class, runId);
    }

    private String status(Long runId) {
        return jdbc.queryForObject("SELECT status FROM job_runs WHERE id = ?", String.class, runId);
    }

    private List<String> statuses() {
        return jdbc.queryForList("SELECT status FROM job_runs ORDER BY id", String.class);
    }

    private static JobOutcome success() {
        return JobOutcomes.cleanup("완료", Map.of());
    }

    private static void await(CountDownLatch latch) {
        try {
            assertThat(latch.await(10, TimeUnit.SECONDS)).isTrue();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }
}
