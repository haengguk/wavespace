package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.support.AuthTestClient;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static io.github.haengguk.wavespace.support.AuthTestClient.ORIGIN;
import static io.github.haengguk.wavespace.support.AuthTestClient.PASSWORD;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueUsername;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 카운터는 컨텍스트 안에서 공유되므로 테스트마다 다른 IP·아이디를 써서 서로 영향을 주지 않게 함
@PostgreSqlIntegrationTest
class RateLimitIntegrationTests {

    private static final String LOGIN_FAILED = "아이디 또는 비밀번호가 올바르지 않습니다.";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private AuthTestClient client;

    @BeforeEach
    void setUp() {
        client = new AuthTestClient(mockMvc, objectMapper);
    }

    @AfterEach
    void cleanUpTokens() {
        jdbcTemplate.update("DELETE FROM refresh_tokens");
        jdbcTemplate.update("DELETE FROM user_daily_visits");
        jdbcTemplate.update("DELETE FROM email_tokens");
    }

    @Test
    void 같은_아이디로_5번_실패하면_맞는_비밀번호도_429로_막는다() throws Exception {
        String username = client.signUpUser("rl");
        for (int attempt = 0; attempt < 5; attempt++) {
            client.login(username, "wrong-password-1", uniqueIp())
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.message").value(LOGIN_FAILED));
        }

        MvcResult blocked = client.login(username, PASSWORD, uniqueIp())
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"))
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andReturn();

        assertThat(retryAfter(blocked)).isBetween(1L, 15 * 60L);
    }

    @Test
    void 없는_아이디도_같은_방식으로_잠겨_계정_존재_여부가_드러나지_않는다() throws Exception {
        String existing = client.signUpUser("rl");
        String missing = uniqueUsername("nobody");
        for (int attempt = 0; attempt < 5; attempt++) {
            client.login(existing, "wrong-password-1", uniqueIp()).andExpect(status().isUnauthorized());
            client.login(missing, "wrong-password-1", uniqueIp()).andExpect(status().isUnauthorized());
        }

        MvcResult existingBlocked = client.login(existing, PASSWORD, uniqueIp()).andExpect(status().isTooManyRequests()).andReturn();
        MvcResult missingBlocked = client.login(missing, PASSWORD, uniqueIp()).andExpect(status().isTooManyRequests()).andReturn();

        assertThat(existingBlocked.getResponse().getContentAsString())
                .isEqualTo(missingBlocked.getResponse().getContentAsString());
    }

    @Test
    void 아이디_잠금은_대소문자와_앞뒤_공백을_구분하지_않는다() throws Exception {
        String username = client.signUpUser("rl");
        for (int attempt = 0; attempt < 5; attempt++) {
            client.login(attempt % 2 == 0 ? username.toUpperCase() : " " + username, "wrong-password-1", uniqueIp())
                    .andExpect(status().isUnauthorized());
        }

        client.login(username, PASSWORD, uniqueIp()).andExpect(status().isTooManyRequests());
    }

    @Test
    void 로그인에_성공하면_실패_횟수가_초기화된다() throws Exception {
        String username = client.signUpUser("rl");
        for (int attempt = 0; attempt < 4; attempt++) {
            client.login(username, "wrong-password-1", uniqueIp()).andExpect(status().isUnauthorized());
        }
        client.login(username, PASSWORD, uniqueIp()).andExpect(status().isOk());

        for (int attempt = 0; attempt < 4; attempt++) {
            client.login(username, "wrong-password-1", uniqueIp()).andExpect(status().isUnauthorized());
        }
        client.login(username, PASSWORD, uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 다른_아이디의_실패는_서로_영향을_주지_않는다() throws Exception {
        String first = client.signUpUser("rl");
        String second = client.signUpUser("rl");
        for (int attempt = 0; attempt < 5; attempt++) {
            client.login(first, "wrong-password-1", uniqueIp()).andExpect(status().isUnauthorized());
        }

        client.login(first, PASSWORD, uniqueIp()).andExpect(status().isTooManyRequests());
        client.login(second, PASSWORD, uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 같은_IP의_로그인_시도는_10분에_20번까지다() throws Exception {
        String ip = uniqueIp();
        for (int attempt = 0; attempt < 20; attempt++) {
            client.login(uniqueUsername("nobody"), PASSWORD, ip).andExpect(status().isUnauthorized());
        }

        MvcResult blocked = client.login(uniqueUsername("nobody"), PASSWORD, ip)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"))
                .andReturn();

        assertThat(retryAfter(blocked)).isBetween(1L, 10 * 60L);
        client.login(uniqueUsername("nobody"), PASSWORD, uniqueIp()).andExpect(status().isUnauthorized());
    }

    @Test
    void 같은_IP의_가입은_1시간에_5번까지다() throws Exception {
        String ip = uniqueIp();
        for (int attempt = 0; attempt < 5; attempt++) {
            client.signup(uniqueUsername("rl"), PASSWORD, ip).andExpect(status().isCreated());
        }

        MvcResult blocked = client.signup(uniqueUsername("rl"), PASSWORD, ip)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"))
                .andReturn();

        assertThat(retryAfter(blocked)).isBetween(1L, 60 * 60L);
        client.signup(uniqueUsername("rl"), PASSWORD, uniqueIp()).andExpect(status().isCreated());
    }

    @Test
    void 검증에_실패한_가입_요청은_횟수에_세지_않는다() throws Exception {
        String ip = uniqueIp();
        for (int attempt = 0; attempt < 8; attempt++) {
            client.signup("x", PASSWORD, ip).andExpect(status().isBadRequest());
        }

        client.signup(uniqueUsername("rl"), PASSWORD, ip).andExpect(status().isCreated());
    }

    @Test
    void 같은_IP의_토큰_갱신은_1분에_60번까지다() throws Exception {
        String ip = uniqueIp();
        for (int attempt = 0; attempt < 60; attempt++) {
            client.refresh(null, ORIGIN, ip).andExpect(status().isUnauthorized());
        }

        MvcResult blocked = client.refresh(null, ORIGIN, ip)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"))
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andReturn();

        assertThat(retryAfter(blocked)).isBetween(1L, 60L);
        // 429에는 쿠키 삭제를 싣지 않음. 정상 토큰을 가진 사용자의 세션을 지우지 않기 위함
        assertThat(blocked.getResponse().getHeader(HttpHeaders.SET_COOKIE)).isNull();
    }

    @Test
    void 비밀번호_변경과_탈퇴는_현재_비밀번호_실패_한도를_함께_쓴다() throws Exception {
        String username = client.signUpUser("rl");
        AuthTestClient.Session session = client.login(username);
        String wrong = "{\"currentPassword\":\"wrong-password-1\",\"password\":\"brand-new-password-1\"}";
        for (int attempt = 0; attempt < 3; attempt++) {
            mockMvc.perform(authorized(put("/api/users/me"), session).content(wrong))
                    .andExpect(status().isBadRequest());
        }
        for (int attempt = 0; attempt < 2; attempt++) {
            mockMvc.perform(authorized(post("/api/users/me/withdrawal"), session)
                            .content("{\"currentPassword\":\"wrong-password-1\"}"))
                    .andExpect(status().isBadRequest());
        }

        MvcResult blocked = mockMvc.perform(authorized(post("/api/users/me/withdrawal"), session)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
                .andReturn();

        assertThat(retryAfter(blocked)).isBetween(1L, 15 * 60L);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT deleted_at IS NULL FROM users WHERE username = ?", Boolean.class, username)).isTrue();
    }

    private MockHttpServletRequestBuilder authorized(MockHttpServletRequestBuilder builder,
            AuthTestClient.Session session) {
        return builder
                .header(AuthTestClient.IP_HEADER, uniqueIp())
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken())
                .contentType(MediaType.APPLICATION_JSON);
    }

    private long retryAfter(MvcResult result) {
        String value = result.getResponse().getHeader(HttpHeaders.RETRY_AFTER);
        assertThat(value).isNotNull();
        return Long.parseLong(value);
    }
}
