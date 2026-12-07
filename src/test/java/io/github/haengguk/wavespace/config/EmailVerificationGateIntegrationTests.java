package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.mail.LoggingMailSender;
import io.github.haengguk.wavespace.mail.MailMessage;
import io.github.haengguk.wavespace.mail.MailSender;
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
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static io.github.haengguk.wavespace.support.AuthTestClient.PASSWORD;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueEmail;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueUsername;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 다른 통합 테스트는 관문을 끈 채로 돌기 때문에 이 클래스에서만 운영과 같은 값으로 켬
@PostgreSqlIntegrationTest
@TestPropertySource(properties = "app.auth.email-verification-required=true")
class EmailVerificationGateIntegrationTests {

    private static final Pattern TOKEN_IN_LINK = Pattern.compile("token=([A-Za-z0-9_-]+)");

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private MailSender mailSender;

    private AuthTestClient client;
    private LoggingMailSender mails;

    @BeforeEach
    void setUp() {
        client = new AuthTestClient(mockMvc, objectMapper);
        mails = (LoggingMailSender) mailSender;
        mails.clear();
    }

    // 다른 테스트가 사용자 행을 일괄 삭제할 수 있도록 토큰 행을 남기지 않음
    @AfterEach
    void cleanUp() {
        jdbcTemplate.update("DELETE FROM refresh_tokens");
        jdbcTemplate.update("DELETE FROM user_daily_visits");
        jdbcTemplate.update("DELETE FROM email_tokens");
    }

    @Test
    void 가입_직후_로그인하면_대기_상태이고_변경_요청은_403이지만_조회와_재발송은_된다() throws Exception {
        String username = uniqueUsername("gate");
        String email = uniqueEmail();
        client.signup(username, PASSWORD, email, uniqueIp()).andExpect(status().isCreated());

        Session session = client.login(username);

        assertThat(session.body().get("user").get("emailVerificationPending").asBoolean()).isTrue();
        authorized(post("/api/users/me/onboarding/complete"), session)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"))
                .andExpect(jsonPath("$.message").value(EmailVerificationGateFilter.MESSAGE));
        authorized(put("/api/users/me/genres").contentType(MediaType.APPLICATION_JSON).content("{\"genres\":[]}"),
                session)
                .andExpect(status().isForbidden());
        authorized(get("/api/users/me"), session)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.emailVerificationPending").value(true));
        authorized(post("/api/users/me/email/verification"), session).andExpect(status().isAccepted());
        assertThat(jdbcTemplate.queryForObject(
                "SELECT onboarded_at IS NULL FROM users WHERE username = ?", Boolean.class, username)).isTrue();
    }

    @Test
    void 인증하면_같은_액세스_토큰으로_바로_이용할_수_있다() throws Exception {
        String username = uniqueUsername("gate");
        String email = uniqueEmail();
        client.signup(username, PASSWORD, email, uniqueIp()).andExpect(status().isCreated());
        Session session = client.login(username);

        mockMvc.perform(post("/api/auth/email/verify")
                        .header(AuthTestClient.IP_HEADER, uniqueIp())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("token", tokenOf(lastMailTo(email))))))
                .andExpect(status().isNoContent());

        authorized(post("/api/users/me/onboarding/complete"), session).andExpect(status().isNoContent());
        authorized(get("/api/users/me"), session)
                .andExpect(jsonPath("$.emailVerificationPending").value(false))
                .andExpect(jsonPath("$.onboardingCompleted").value(true));
        assertThat(client.login(username).body().get("user").get("emailVerificationPending").asBoolean()).isFalse();
    }

    @Test
    void 이메일이_없는_예전_비밀번호_계정도_대기_상태다() throws Exception {
        String username = uniqueUsername("gate");
        client.signup(username, PASSWORD, uniqueEmail(), uniqueIp()).andExpect(status().isCreated());
        jdbcTemplate.update("UPDATE users SET email = NULL WHERE username = ?", username);

        Session session = client.login(username);

        assertThat(session.body().get("user").get("emailVerificationPending").asBoolean()).isTrue();
        authorized(post("/api/users/me/onboarding/complete"), session).andExpect(status().isForbidden());
    }

    @Test
    void 소셜_가입_계정은_이메일이_미인증이어도_막지_않는다() throws Exception {
        String username = uniqueUsername("gate");
        client.signup(username, PASSWORD, uniqueEmail(), uniqueIp()).andExpect(status().isCreated());
        jdbcTemplate.update("UPDATE users SET signup_method = 'NAVER' WHERE username = ?", username);

        Session session = client.login(username);

        assertThat(session.body().get("user").get("emailVerificationPending").asBoolean()).isFalse();
        authorized(post("/api/users/me/onboarding/complete"), session).andExpect(status().isNoContent());
    }

    private ResultActions authorized(MockHttpServletRequestBuilder builder, Session session) throws Exception {
        return mockMvc.perform(builder
                .header(AuthTestClient.IP_HEADER, uniqueIp())
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken()));
    }

    private MailMessage lastMailTo(String email) {
        List<MailMessage> found = mails.sentMessages().stream()
                .filter(mail -> mail.to().equals(email.trim().toLowerCase()))
                .toList();
        assertThat(found).as("%s로 보낸 메일", email).isNotEmpty();
        return found.get(found.size() - 1);
    }

    private String tokenOf(MailMessage mail) {
        Matcher matcher = TOKEN_IN_LINK.matcher(mail.text());
        assertThat(matcher.find()).as("메일 본문의 링크").isTrue();
        return matcher.group(1);
    }
}
