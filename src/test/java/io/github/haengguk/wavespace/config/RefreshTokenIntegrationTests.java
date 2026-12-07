package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.services.RefreshTokenService;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.AuthTestClient.Session;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static io.github.haengguk.wavespace.support.AuthTestClient.ORIGIN;
import static io.github.haengguk.wavespace.support.AuthTestClient.PASSWORD;
import static io.github.haengguk.wavespace.support.AuthTestClient.sha256;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class RefreshTokenIntegrationTests {

    private static final String PROTECTED_PATH = "/api/users/me/reviews";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;
    @Autowired
    private RefreshTokenService refreshTokenService;

    private AuthTestClient client;

    @BeforeEach
    void setUp() {
        client = new AuthTestClient(mockMvc, objectMapper);
    }

    // 다른 테스트가 사용자 행을 일괄 삭제할 수 있도록 리프레시 토큰 행을 남기지 않음
    @AfterEach
    void cleanUpTokens() {
        jdbcTemplate.update("DELETE FROM refresh_tokens");
        jdbcTemplate.update("DELETE FROM user_daily_visits");
        jdbcTemplate.update("DELETE FROM email_tokens");
    }

    @Test
    void 로그인은_HttpOnly_SameSite_Strict_쿠키를_api_auth_경로에_심는다() throws Exception {
        String username = client.signUpUser("rt");

        MvcResult result = client.login(username, PASSWORD, uniqueIp()).andExpect(status().isOk()).andReturn();

        String setCookie = result.getResponse().getHeader(HttpHeaders.SET_COOKIE);
        assertThat(setCookie).startsWith("wavespace_rt=")
                .contains("HttpOnly")
                .contains("SameSite=Strict")
                .contains("Path=/api/auth")
                .contains("Max-Age=2592000")
                .doesNotContain("Domain=");
        // 로컬·테스트 설정은 cookie-secure=false, 운영 프로필은 true
        assertThat(setCookie).doesNotContain("Secure");
    }

    @Test
    void 리프레시_토큰은_해시만_저장하고_원문은_남기지_않는다() throws Exception {
        Session session = client.signUpAndLogin("rt");

        Integer rawMatches = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM refresh_tokens WHERE token_hash = ?", Integer.class, session.refreshToken());
        String stored = jdbcTemplate.queryForObject("SELECT token_hash FROM refresh_tokens", String.class);
        String userAgent = jdbcTemplate.queryForObject("SELECT user_agent FROM refresh_tokens", String.class);

        assertThat(rawMatches).isZero();
        assertThat(stored).isEqualTo(sha256(session.refreshToken())).hasSize(64);
        assertThat(userAgent).isEqualTo("AuthTestClient/1.0");
        assertThat(session.refreshToken()).hasSize(43);
    }

    @Test
    void 갱신하면_토큰이_회전되고_같은_family로_이어진다() throws Exception {
        Session login = client.signUpAndLogin("rt");

        Session refreshed = client.refreshSession(login.refreshToken());

        assertThat(refreshed.refreshToken()).isNotBlank().isNotEqualTo(login.refreshToken());
        assertThat(refreshed.accessToken()).isNotBlank();
        assertThat(refreshed.body().get("user").get("username").asText()).isEqualTo(login.username());
        List<String> families = jdbcTemplate.queryForList("SELECT DISTINCT family_id::text FROM refresh_tokens", String.class);
        assertThat(families).hasSize(1);
        assertThat(rotatedAtOf(login.refreshToken())).isNotNull();
        assertThat(rotatedAtOf(refreshed.refreshToken())).isNull();
        mockMvc.perform(get(PROTECTED_PATH).header(HttpHeaders.AUTHORIZATION, "Bearer " + refreshed.accessToken()))
                .andExpect(status().isOk());
    }

    @Test
    void 갱신을_거듭해도_수명이_다시_30일로_늘어난다() throws Exception {
        Session login = client.signUpAndLogin("rt");
        jdbcTemplate.update("UPDATE refresh_tokens SET expires_at = ?", Timestamp.valueOf(LocalDateTime.now(clock).plusDays(1)));

        Session refreshed = client.refreshSession(login.refreshToken());

        LocalDateTime expiresAt = jdbcTemplate.queryForObject(
                "SELECT expires_at FROM refresh_tokens WHERE token_hash = ?", LocalDateTime.class,
                sha256(refreshed.refreshToken()));
        assertThat(expiresAt).isAfter(LocalDateTime.now(clock).plusDays(29));
    }

    @Test
    void 쿠키가_없거나_엉터리면_401과_함께_쿠키를_지운다() throws Exception {
        client.refresh(null, ORIGIN, uniqueIp())
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));
        client.refresh("not-a-real-token", ORIGIN, uniqueIp())
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value(RefreshTokenService.INVALID_SESSION_MESSAGE));
    }

    @Test
    void 유예_시간_안의_재사용은_액세스_토큰만_주고_쿠키는_건드리지_않는다() throws Exception {
        Session login = client.signUpAndLogin("rt");
        Session first = client.refreshSession(login.refreshToken());

        MvcResult duplicate = client.refresh(login.refreshToken(), ORIGIN, uniqueIp())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andReturn();

        assertThat(duplicate.getResponse().getHeader(HttpHeaders.SET_COOKIE)).isNull();
        // family는 폐기되지 않아 새 토큰으로 계속 갱신할 수 있음
        assertThat(client.refreshSession(first.refreshToken()).refreshToken()).isNotBlank();
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM refresh_tokens WHERE revoked_at IS NOT NULL",
                Integer.class)).isZero();
    }

    @Test
    void 유예_시간이_지난_재사용은_탈취로_보고_family_전체를_폐기한다() throws Exception {
        Session login = client.signUpAndLogin("rt");
        Session first = client.refreshSession(login.refreshToken());
        Session second = client.refreshSession(first.refreshToken());
        jdbcTemplate.update("UPDATE refresh_tokens SET rotated_at = ? WHERE token_hash = ?",
                Timestamp.valueOf(LocalDateTime.now(clock).minusSeconds(31)), sha256(first.refreshToken()));

        client.refresh(first.refreshToken(), ORIGIN, uniqueIp())
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value(RefreshTokenService.INVALID_SESSION_MESSAGE));

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM refresh_tokens WHERE revoked_at IS NULL",
                Integer.class)).isZero();
        // 정당한 사용자가 쥐고 있던 최신 토큰도 함께 무효화
        client.refresh(second.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
    }

    @Test
    void 재사용을_감지해도_다른_로그인의_family는_그대로_유지된다() throws Exception {
        String username = client.signUpUser("rt");
        Session phone = client.login(username);
        Session laptop = client.login(username);
        Session phoneRotated = client.refreshSession(phone.refreshToken());
        jdbcTemplate.update("UPDATE refresh_tokens SET rotated_at = ? WHERE token_hash = ?",
                Timestamp.valueOf(LocalDateTime.now(clock).minusSeconds(40)), sha256(phone.refreshToken()));

        client.refresh(phone.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());

        client.refresh(phoneRotated.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        client.refresh(laptop.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 만료된_리프레시_토큰은_거절한다() throws Exception {
        Session login = client.signUpAndLogin("rt");
        jdbcTemplate.update("UPDATE refresh_tokens SET expires_at = ?", Timestamp.valueOf(LocalDateTime.now(clock).minusMinutes(1)));

        client.refresh(login.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
    }

    @Test
    void 같은_토큰으로_동시에_갱신해도_하나만_회전하고_나머지는_유예로_처리된다() throws Exception {
        Session login = client.signUpAndLogin("rt");
        ExecutorService executor = Executors.newFixedThreadPool(4);
        try {
            List<Callable<MvcResult>> requests = new ArrayList<>();
            for (int index = 0; index < 4; index++) {
                requests.add(() -> client.refresh(login.refreshToken(), ORIGIN, uniqueIp()).andReturn());
            }
            List<Future<MvcResult>> futures = executor.invokeAll(requests);

            int withCookie = 0;
            for (Future<MvcResult> future : futures) {
                MvcResult result = future.get(30, TimeUnit.SECONDS);
                assertThat(result.getResponse().getStatus()).isEqualTo(200);
                if (result.getResponse().getHeader(HttpHeaders.SET_COOKIE) != null) {
                    withCookie++;
                }
            }
            assertThat(withCookie).isEqualTo(1);
        } finally {
            executor.shutdownNow();
        }
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM refresh_tokens", Integer.class)).isEqualTo(2);
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM refresh_tokens WHERE revoked_at IS NOT NULL",
                Integer.class)).isZero();
    }

    @Test
    void 로그아웃은_그_family만_폐기하고_쿠키를_지운다() throws Exception {
        String username = client.signUpUser("rt");
        Session phone = client.login(username);
        Session laptop = client.login(username);

        client.logout(phone.refreshToken(), ORIGIN, uniqueIp())
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));

        client.refresh(phone.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        client.refresh(laptop.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 쿠키가_없어도_로그아웃은_204다() throws Exception {
        client.logout(null, ORIGIN, uniqueIp()).andExpect(status().isNoContent());
        client.logout("not-a-real-token", ORIGIN, uniqueIp()).andExpect(status().isNoContent());
    }

    @Test
    void 모든_기기에서_로그아웃하면_모든_family가_폐기된다() throws Exception {
        String username = client.signUpUser("rt");
        Session phone = client.login(username);
        Session laptop = client.login(username);
        String other = client.signUpAndLogin("rt").refreshToken();

        mockMvc.perform(post("/api/users/me/sessions/revoke-all")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + phone.accessToken()))
                .andExpect(status().isNoContent())
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));

        client.refresh(phone.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        client.refresh(laptop.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        client.refresh(other, ORIGIN, uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 모든_기기_로그아웃은_로그인이_필요하다() throws Exception {
        mockMvc.perform(post("/api/users/me/sessions/revoke-all"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void 비밀번호를_바꾸면_모든_세션이_폐기된다() throws Exception {
        String username = client.signUpUser("rt");
        Session phone = client.login(username);
        Session laptop = client.login(username);

        mockMvc.perform(put("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + phone.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\",\"password\":\"another-password-2\"}"))
                .andExpect(status().isOk());

        client.refresh(phone.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        client.refresh(laptop.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        client.login(username, "another-password-2", uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 소개만_바꾸면_세션은_유지된다() throws Exception {
        Session session = client.signUpAndLogin("rt");

        mockMvc.perform(put("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bio\":\"소개\"}"))
                .andExpect(status().isOk());

        client.refresh(session.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 탈퇴하면_모든_세션이_폐기된다() throws Exception {
        String username = client.signUpUser("rt");
        Session phone = client.login(username);
        Session laptop = client.login(username);

        mockMvc.perform(post("/api/users/me/withdrawal")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + phone.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isNoContent());

        client.refresh(phone.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        client.refresh(laptop.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
    }

    @Test
    void 쿠키_엔드포인트는_Origin이_없거나_허용_목록에_없으면_403이다() throws Exception {
        Session session = client.signUpAndLogin("rt");

        client.refresh(session.refreshToken(), null, uniqueIp())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        client.refresh(session.refreshToken(), "http://evil.example", uniqueIp()).andExpect(status().isForbidden());
        client.logout(session.refreshToken(), null, uniqueIp()).andExpect(status().isForbidden());
        client.logout(session.refreshToken(), "http://evil.example", uniqueIp()).andExpect(status().isForbidden());

        // 거절된 요청은 토큰을 건드리지 않음
        client.refresh(session.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 로그인과_가입은_Origin_검사_대상이_아니다() throws Exception {
        String username = client.signUpUser("rt");

        client.login(username, PASSWORD, uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 만료와_폐기_후_7일이_지난_행만_정리한다() throws Exception {
        Session active = client.signUpAndLogin("rt");
        Session rotatedOld = client.signUpAndLogin("rt");
        Session revokedOld = client.signUpAndLogin("rt");
        Session revokedRecent = client.signUpAndLogin("rt");
        Session expired = client.signUpAndLogin("rt");
        LocalDateTime now = LocalDateTime.now(clock);
        jdbcTemplate.update("UPDATE refresh_tokens SET rotated_at = ? WHERE token_hash = ?",
                Timestamp.valueOf(now.minusDays(8)), sha256(rotatedOld.refreshToken()));
        jdbcTemplate.update("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?",
                Timestamp.valueOf(now.minusDays(8)), sha256(revokedOld.refreshToken()));
        jdbcTemplate.update("UPDATE refresh_tokens SET revoked_at = ? WHERE token_hash = ?",
                Timestamp.valueOf(now.minusDays(1)), sha256(revokedRecent.refreshToken()));
        jdbcTemplate.update("UPDATE refresh_tokens SET expires_at = ? WHERE token_hash = ?",
                Timestamp.valueOf(now.minusMinutes(1)), sha256(expired.refreshToken()));

        int removed = refreshTokenService.purgeStale();

        assertThat(removed).isEqualTo(3);
        List<String> remaining = jdbcTemplate.queryForList("SELECT token_hash FROM refresh_tokens", String.class);
        assertThat(remaining).containsExactlyInAnyOrder(sha256(active.refreshToken()), sha256(revokedRecent.refreshToken()));
    }

    private Timestamp rotatedAtOf(String rawToken) throws Exception {
        return jdbcTemplate.queryForObject("SELECT rotated_at FROM refresh_tokens WHERE token_hash = ?",
                Timestamp.class, sha256(rawToken));
    }
}
