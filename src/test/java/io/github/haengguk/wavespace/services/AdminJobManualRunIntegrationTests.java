package io.github.haengguk.wavespace.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 공연 동기화를 켜되 KOPIS 키를 비워, 수동 실행이 외부 호출 없이 건너뜀으로 끝나게 함
@PostgreSqlIntegrationTest
@TestPropertySource(properties = {"app.concert.sync.enabled=true", "app.kopis.service-key="})
class AdminJobManualRunIntegrationTests {

    private static final String RUNS = "/api/admin/jobs/CONCERT_SYNC/runs";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private Clock clock;

    private long admin;
    private String bearer;
    private LocalDateTime now;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM job_runs");
        jdbc.update("DELETE FROM admin_audit_logs");
        now = LocalDateTime.now(clock).withNano(0);
        String name = "manualboss" + System.nanoTime() % 1_000_000;
        jdbc.update("INSERT INTO users (username, password, created_at, signup_method, role) "
                + "VALUES (?, 'x', ?, 'PASSWORD', 'ADMIN')", name, now.minusDays(30));
        admin = jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, name);
        bearer = "Bearer " + jwtUtil.createJwtToken(admin);
    }

    @AfterEach
    void tearDown() {
        jdbc.update("DELETE FROM job_runs");
        jdbc.update("DELETE FROM admin_audit_logs");
    }

    @Test
    void 수동_실행은_202로_받고_별도_스레드에서_끝낸_뒤_관리_기록을_남긴다() throws Exception {
        JsonNode started = json(mockMvc.perform(post(RUNS).header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isAccepted()));
        long runId = started.get("runId").asLong();

        JsonNode run = awaitFinished(runId);

        assertThat(run.get("status").asText()).isEqualTo("SKIPPED");
        assertThat(run.get("summary").asText()).isEqualTo("KOPIS 서비스 키가 없어 건너뜀");
        assertThat(run.get("trigger").asText()).isEqualTo("MANUAL");
        assertThat(run.get("triggeredBy").get("id").asLong()).isEqualTo(admin);
        Map<String, Object> log = jdbc.queryForMap("SELECT admin_id, action, target_type, target_id, "
                + "details ->> 'job' AS job FROM admin_audit_logs");
        assertThat(log).containsEntry("admin_id", admin).containsEntry("action", "JOB_RUN")
                .containsEntry("target_type", "JOB_RUN").containsEntry("target_id", runId)
                .containsEntry("job", "CONCERT_SYNC");
    }

    @Test
    void 실행_중이면_막는다() throws Exception {
        jdbc.update("INSERT INTO job_runs (job, trigger, status, started_at) VALUES ('CONCERT_SYNC', 'SCHEDULE', "
                + "'RUNNING', ?)", now.minusMinutes(2));

        mockMvc.perform(post(RUNS).header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("실행 중입니다. 끝난 뒤에 다시 실행할 수 있습니다."));
    }

    @Test
    void 삼십분_안에_시작한_작업은_막고_건너뜀은_세지_않는다() throws Exception {
        jdbc.update("INSERT INTO job_runs (job, trigger, status, started_at, finished_at) VALUES ('CONCERT_SYNC', "
                + "'SCHEDULE', 'SUCCEEDED', ?, ?)", now.minusMinutes(10), now.minusMinutes(5));
        jdbc.update("INSERT INTO job_runs (job, trigger, status, started_at, finished_at) VALUES ('CONCERT_SYNC', "
                + "'MANUAL', 'SKIPPED', ?, ?)", now.minusMinutes(1), now.minusMinutes(1));
        String availableAt = now.minusMinutes(10).plusMinutes(30).toLocalTime().toString().substring(0, 5);

        mockMvc.perform(post(RUNS).header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(containsString(availableAt + "부터 다시 실행할 수 있습니다")));
        mockMvc.perform(get("/api/admin/jobs").header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].manual.allowed").value(false))
                .andExpect(jsonPath("$.jobs[?(@.job == 'CONCERT_SYNC')].enabled").value(true));
    }

    private JsonNode awaitFinished(long runId) throws Exception {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(10));
        while (true) {
            JsonNode run = json(mockMvc.perform(get("/api/admin/jobs/runs/" + runId)
                    .header(HttpHeaders.AUTHORIZATION, bearer)).andExpect(status().isOk()));
            if (!"RUNNING".equals(run.get("status").asText()) || Instant.now().isAfter(deadline)) {
                return run;
            }
            Thread.sleep(50);
        }
    }

    private JsonNode json(ResultActions actions) throws Exception {
        return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString());
    }
}
