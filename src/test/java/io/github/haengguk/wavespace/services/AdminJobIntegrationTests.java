package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.FailingJob;
import io.github.haengguk.wavespace.models.ExternalApi;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.repositories.ExternalApiUsageRepository;
import io.github.haengguk.wavespace.services.jobs.JobOutcome;
import io.github.haengguk.wavespace.services.jobs.JobOutcomes;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunWriter;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 테스트 설정은 카탈로그·공연 동기화가 꺼진 상태. 실제 외부 호출 없이 기록·조회·막는 조건만 확인
@PostgreSqlIntegrationTest
class AdminJobIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private Clock clock;
    @Autowired
    private JobRunRecorder recorder;
    @Autowired
    private AdminStatsCalculator statsCalculator;
    @Autowired
    private StatsRetentionJob retentionJob;
    @Autowired
    private ExternalApiUsageRepository usageRepository;
    @Autowired
    private ExternalApiUsageRecorder usageRecorder;
    @Autowired
    private PlatformTransactionManager transactionManager;

    private LocalDateTime now;
    private long admin;
    private String adminToken;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM job_runs");
        jdbc.update("DELETE FROM external_api_usage");
        now = LocalDateTime.now(clock).withNano(0);
        String name = "jobboss" + SEQUENCE.incrementAndGet();
        jdbc.update("INSERT INTO users (username, password, created_at, signup_method, role) "
                + "VALUES (?, 'x', ?, 'PASSWORD', 'ADMIN')", name, now.minusDays(30));
        admin = jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, name);
        adminToken = jwtUtil.createJwtToken(admin);
    }

    @AfterEach
    void tearDown() {
        jdbc.update("DELETE FROM job_runs");
        jdbc.update("DELETE FROM external_api_usage");
        jdbc.update("DELETE FROM admin_audit_logs");
    }

    @Test
    void 기록기는_시작_행을_남기고_결과를_같은_행에_반영한다() {
        JobOutcome outcome = recorder.run(Job.REFRESH_TOKEN_CLEANUP, JobTrigger.SCHEDULE, null, () -> {
            assertThat(jdbc.queryForObject("SELECT status FROM job_runs", String.class)).isEqualTo("RUNNING");
            return JobOutcomes.cleanup("만료·폐기된 리프레시 토큰 2건 정리", Map.of("removed", 2));
        });

        assertThat(outcome.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        Map<String, Object> row = jdbc.queryForMap("SELECT job, trigger, status, summary, result ->> 'removed' AS removed, "
                + "finished_at IS NOT NULL AS finished FROM job_runs");
        assertThat(row).containsEntry("job", "REFRESH_TOKEN_CLEANUP").containsEntry("trigger", "SCHEDULE")
                .containsEntry("status", "SUCCEEDED").containsEntry("summary", "만료·폐기된 리프레시 토큰 2건 정리")
                .containsEntry("removed", "2").containsEntry("finished", true);
    }

    @Test
    void 본문의_예외는_삼키고_종류만_실패로_남긴다() {
        JobOutcome outcome = recorder.run(Job.CHART_SYNC, JobTrigger.SCHEDULE, null, () -> {
            throw new IllegalStateException("https://example.invalid?key=secret");
        });

        assertThat(outcome.status()).isEqualTo(JobRunStatus.FAILED);
        Map<String, Object> row = jdbc.queryForMap("SELECT status, error FROM job_runs");
        assertThat(row).containsEntry("status", "FAILED").containsEntry("error", "IllegalStateException");
    }

    @Test
    void 서버가_다시_뜨면_잠금을_쓰기_전_버전이_남긴_실행_중_기록을_실패로_닫는다() {
        insertRun(Job.CONCERT_SYNC, "RUNNING", now.minusMinutes(5), null);

        recorder.closeAbandonedRuns();

        Map<String, Object> row = jdbc.queryForMap("SELECT status, summary, finished_at IS NOT NULL AS finished "
                + "FROM job_runs");
        assertThat(row).containsEntry("status", "FAILED").containsEntry("summary", JobRunWriter.RESTART_SUMMARY)
                .containsEntry("finished", true);
    }

    @Test
    void 작업_목록은_예약과_마지막_결과와_연속_실패를_보인다() throws Exception {
        insertRun(Job.CONCERT_SYNC, "SUCCEEDED", now.minusDays(3), null);
        insertRun(Job.CONCERT_SYNC, "FAILED", now.minusDays(2), "KopisException 400");
        insertRun(Job.CONCERT_SYNC, "SKIPPED", now.minusDays(1).minusHours(1), null);
        insertRun(Job.CONCERT_SYNC, "FAILED", now.minusDays(1), "KopisException 400");

        adminGet("/api/admin/jobs")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.jobs", hasSize(Job.values().length)))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].label").value("공연 동기화(KOPIS)"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].schedule").value("매일 05:30"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].enabled").value(false))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].nextRunAt").value(hasItem(nullValue())))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].manual.allowed").value(false))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].lastRun.status").value("FAILED"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].lastRun.error").value("KopisException 400"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].consecutiveFailures").value(2))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].gauges[0].label").value("KOPIS 기준일"))
                // 정리 작업은 항상 켜져 있고 수동 실행 대상이 아님
                .andExpect(jsonPath("$.jobs[?(@.job == 'STATS_RETENTION')].enabled").value(true))
                .andExpect(jsonPath("$.jobs[?(@.job == 'STATS_RETENTION')].schedule").value("매일 03:50"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'STATS_RETENTION')].manual").value(hasItem(nullValue())))
                .andExpect(jsonPath("$.jobs[?(@.job == 'STATS_RETENTION')].group").value("CLEANUP"))
                // 사진 정리는 주 1회이고, 저장소가 꺼진 서버에서는 꺼짐
                .andExpect(jsonPath("$.jobs[?(@.job == 'AVATAR_ORPHAN_CLEANUP')].schedule").value("매주 일요일 03:30"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'AVATAR_ORPHAN_CLEANUP')].enabled").value(false))
                .andExpect(jsonPath("$.jobs[?(@.job == 'AVATAR_ORPHAN_CLEANUP')].manual.allowed").value(false))
                .andExpect(jsonPath("$.jobs[?(@.job == 'AVATAR_ORPHAN_CLEANUP')].gauges[0].label").value("사진이 있는 회원"))
                // 주간 디깅은 외부 호출 없는 생성 작업이라 카탈로그 배치와 따로 켜지고 수동 실행 가능
                .andExpect(jsonPath("$.jobs[?(@.job == 'CATALOG_EXPAND')].group").value("EXTERNAL"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CATALOG_EXPAND')].schedule").value("매일 02:00"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CATALOG_EXPAND')].enabled").value(false))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CATALOG_EXPAND')].manual.allowed").value(false))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CATALOG_EXPAND')].gauges[0].hint").value("상한 5000명"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CATALOG_EXPAND')].gauges[1].label").value("판단을 기다리는 후보"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CATALOG_EXPAND')].gauges[2].label").value("먼저 채울 아티스트"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'WEEKLY_DIG')].group").value("GENERATE"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'WEEKLY_DIG')].schedule").value("매주 월요일 06:00"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'WEEKLY_DIG')].enabled").value(true))
                .andExpect(jsonPath("$.jobs[?(@.job == 'WEEKLY_DIG')].manual.allowed").value(true))
                .andExpect(jsonPath("$.jobs[?(@.job == 'WEEKLY_DIG')].gauges[0].label").value("이번 주 묶음"))
                // 취향 이웃 계산도 외부 호출 없는 생성 작업이라 따로 켜지고 수동 실행 가능
                .andExpect(jsonPath("$.jobs[?(@.job == 'TASTE_NEIGHBOR_SYNC')].group").value("GENERATE"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'TASTE_NEIGHBOR_SYNC')].schedule").value("매일 03:55"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'TASTE_NEIGHBOR_SYNC')].enabled").value(true))
                .andExpect(jsonPath("$.jobs[?(@.job == 'TASTE_NEIGHBOR_SYNC')].manual.allowed").value(true))
                .andExpect(jsonPath("$.jobs[?(@.job == 'TASTE_NEIGHBOR_SYNC')].gauges[0].label").value("취향 이웃"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'TASTE_NEIGHBOR_SYNC')].gauges[1].label")
                        .value("이웃이 있는 회원"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'SONG_VERSION_LINK')].group").value("GENERATE"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'SONG_VERSION_LINK')].schedule").value("매일 05:50"))
                .andExpect(jsonPath("$.jobs[?(@.job == 'SONG_VERSION_LINK')].enabled").value(true))
                .andExpect(jsonPath("$.jobs[?(@.job == 'SONG_VERSION_LINK')].manual.allowed").value(true))
                .andExpect(jsonPath("$.jobs[?(@.job == 'SONG_VERSION_LINK')].gauges[0].label").value("같은 곡 묶음"))
                .andExpect(jsonPath("$.external.setlistFm.configured").value(true))
                .andExpect(jsonPath("$.external.setlistFm.dailyLimit").value(1000));
    }

    @Test
    void 작업_목록은_끝난_실행의_최근_20회와_30일_결과_횟수를_준다() throws Exception {
        // 25일 전부터 하루 한 번, 5의 배수 날은 실패. 2시간 전 부분 성공, 실행 중과 40일 전 건너뜀은 빠짐
        for (int day = 25; day >= 1; day--) {
            insertRun(Job.CHART_SYNC, day % 5 == 0 ? "FAILED" : "SUCCEEDED", now.minusDays(day), null);
        }
        insertRun(Job.CHART_SYNC, "PARTIAL", now.minusHours(2), null);
        insertRun(Job.CHART_SYNC, "RUNNING", now.minusMinutes(1), null);
        insertRun(Job.CHART_SYNC, "SKIPPED", now.minusDays(40), null);

        String chart = "$.jobs[?(@.job == 'CHART_SYNC')]";
        adminGet("/api/admin/jobs")
                .andExpect(status().isOk())
                .andExpect(jsonPath(chart + ".recentRuns[*].status", hasSize(20)))
                // 오래된 것부터: 19일 전 성공 … 2시간 전 부분 성공
                .andExpect(jsonPath(chart + ".recentRuns[0].status").value("SUCCEEDED"))
                .andExpect(jsonPath(chart + ".recentRuns[19].status").value("PARTIAL"))
                .andExpect(jsonPath(chart + ".recentRuns[19].durationSeconds").value(180))
                .andExpect(jsonPath(chart + ".recentRuns[?(@.status == 'FAILED')]", hasSize(3)))
                .andExpect(jsonPath(chart + ".runs30d.succeeded").value(20))
                .andExpect(jsonPath(chart + ".runs30d.partial").value(1))
                .andExpect(jsonPath(chart + ".runs30d.failed").value(5))
                .andExpect(jsonPath(chart + ".runs30d.skipped").value(0))
                // 기록이 없는 작업은 빈 띠와 0
                .andExpect(jsonPath("$.jobs[?(@.job == 'RELEASE_SYNC')].recentRuns[*]", hasSize(0)))
                .andExpect(jsonPath("$.jobs[?(@.job == 'RELEASE_SYNC')].runs30d.failed").value(0));
    }

    @Test
    void 꺼진_작업과_정리_작업은_수동으로_실행할_수_없다() throws Exception {
        mockMvc.perform(post("/api/admin/jobs/CHART_SYNC/runs").header(HttpHeaders.AUTHORIZATION, bearer()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"))
                .andExpect(jsonPath("$.message").value(
                        "이 서버에서는 카탈로그 동기화가 꺼져 있습니다(app.catalog.sync.enabled)."));
        mockMvc.perform(post("/api/admin/jobs/STATS_RETENTION/runs").header(HttpHeaders.AUTHORIZATION, bearer()))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/admin/jobs/AVATAR_ORPHAN_CLEANUP/runs").header(HttpHeaders.AUTHORIZATION, bearer()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("이 서버에서는 사진 저장소가 꺼져 있습니다(app.media.enabled)."));
        mockMvc.perform(post("/api/admin/jobs/NOT_A_JOB/runs").header(HttpHeaders.AUTHORIZATION, bearer()))
                .andExpect(status().isBadRequest());

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM job_runs", Long.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs", Long.class)).isZero();
    }

    @Test
    void 실행_기록은_최근_것부터_보이고_수동_실행은_누가_했는지_보인다() throws Exception {
        insertRun(Job.CHART_SYNC, "SUCCEEDED", now.minusDays(2), null);
        long manual = insertRun(Job.CHART_SYNC, "PARTIAL", now.minusDays(1), null);
        jdbc.update("UPDATE job_runs SET trigger = 'MANUAL', triggered_by = ? WHERE id = ?", admin, manual);
        insertRun(Job.CONCERT_SYNC, "SUCCEEDED", now.minusHours(1), null);

        adminGet("/api/admin/jobs/CHART_SYNC/runs?size=1")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].id").value(manual))
                .andExpect(jsonPath("$.items[0].trigger").value("MANUAL"))
                .andExpect(jsonPath("$.items[0].triggeredBy.id").value(admin));
        adminGet("/api/admin/jobs/runs/" + manual)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PARTIAL"));
        adminGet("/api/admin/jobs/runs/987654321").andExpect(status().isNotFound());
    }

    @Test
    void 관리자가_아니면_작업_화면을_볼_수_없다() throws Exception {
        String name = "jobuser" + SEQUENCE.incrementAndGet();
        jdbc.update("INSERT INTO users (username, password, created_at, signup_method) VALUES (?, 'x', ?, 'PASSWORD')",
                name, now);
        long user = jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, name);

        mockMvc.perform(get("/api/admin/jobs").header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(user)))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/admin/jobs/CONCERT_SYNC/runs"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 개요의_확인할_일에_연속으로_실패한_작업이_오른다() {
        insertRun(Job.CHART_SYNC, "FAILED", now.minusDays(1), "ResourceAccessException");
        insertRun(Job.CONCERT_SYNC, "FAILED", now.minusDays(2), null);
        insertRun(Job.CONCERT_SYNC, "SUCCEEDED", now.minusDays(1), null);

        AdminStatsOverviewResponseDto overview = statsCalculator.overviewAt(7, now);

        assertThat(overview.attention().failingJobs()).containsExactly(new FailingJob("CHART_SYNC", 1));
    }

    @Test
    void 보관_정리는_180일이_지난_실행_기록을_지운다() {
        insertRun(Job.CHART_SYNC, "SUCCEEDED", now.minusDays(181), null);
        insertRun(Job.CHART_SYNC, "SUCCEEDED", now.minusDays(179), null);

        assertThat(retentionJob.purgeJobRuns()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM job_runs", Long.class)).isEqualTo(1);
    }

    @Test
    void 외부_API_사용량은_날마다_더하고_작업_목록에_오늘까지_14일로_채운다() throws Exception {
        LocalDate today = now.toLocalDate();
        usageRepository.add(ExternalApi.SETLIST_FM, today.minusDays(20), 9, 0);
        usageRepository.add(ExternalApi.SETLIST_FM, today.minusDays(3), 4, 0);
        usageRepository.add(ExternalApi.SETLIST_FM, today.minusDays(3), 1, 2);

        assertThat(usageRepository.callsOn(ExternalApi.SETLIST_FM, today.minusDays(3))).isEqualTo(5);
        String days = "$.external.setlistFm.recentDays";
        adminGet("/api/admin/jobs")
                .andExpect(status().isOk())
                .andExpect(jsonPath(days, hasSize(14)))
                .andExpect(jsonPath(days + "[0].date").value(today.minusDays(13).toString()))
                .andExpect(jsonPath(days + "[0].calls").value(0))
                .andExpect(jsonPath(days + "[10].date").value(today.minusDays(3).toString()))
                .andExpect(jsonPath(days + "[10].calls").value(5))
                .andExpect(jsonPath(days + "[10].blocked").value(2))
                .andExpect(jsonPath(days + "[13].date").value(today.toString()));
    }

    @Test
    void 읽기_전용_트랜잭션_안에서도_사용량은_따로_기록된다() {
        LocalDate today = now.toLocalDate();
        TransactionTemplate readOnly = new TransactionTemplate(transactionManager);
        readOnly.setReadOnly(true);
        readOnly.executeWithoutResult(status -> {
            usageRecorder.record(ExternalApi.SETLIST_FM, today, true);
            usageRecorder.record(ExternalApi.SETLIST_FM, today, false);
        });

        Map<String, Object> row = jdbc.queryForMap("SELECT calls, blocked FROM external_api_usage WHERE day = ?", today);
        assertThat(row).containsEntry("calls", 1).containsEntry("blocked", 1);
    }

    @Test
    void 보관_정리는_90일이_지난_외부_API_사용_기록을_지운다() {
        LocalDate today = now.toLocalDate();
        usageRepository.add(ExternalApi.SETLIST_FM, today.minusDays(91), 3, 0);
        usageRepository.add(ExternalApi.SETLIST_FM, today.minusDays(90), 3, 0);

        assertThat(retentionJob.purgeExternalUsage()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM external_api_usage", Long.class)).isEqualTo(1);
    }

    private long insertRun(Job job, String status, LocalDateTime startedAt, String error) {
        LocalDateTime finishedAt = "RUNNING".equals(status) ? null : startedAt.plusMinutes(3);
        jdbc.update("INSERT INTO job_runs (job, trigger, status, started_at, finished_at, error) "
                + "VALUES (?, 'SCHEDULE', ?, ?, ?, ?)", job.name(), status, startedAt, finishedAt, error);
        return jdbc.queryForObject("SELECT MAX(id) FROM job_runs", Long.class);
    }

    private ResultActions adminGet(String path) throws Exception {
        return mockMvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer()));
    }

    private String bearer() {
        return "Bearer " + adminToken;
    }
}
