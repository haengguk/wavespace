package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.mail.LoggingMailSender;
import io.github.haengguk.wavespace.mail.MailMessage;
import io.github.haengguk.wavespace.mail.MailSender;
import io.github.haengguk.wavespace.models.EmailTokenPurpose;
import io.github.haengguk.wavespace.services.EmailTokenService;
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
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static io.github.haengguk.wavespace.support.AuthTestClient.ORIGIN;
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

@PostgreSqlIntegrationTest
class EmailFlowIntegrationTests {

    private static final Pattern TOKEN_IN_LINK = Pattern.compile("token=([A-Za-z0-9_-]+)");
    private static final String NEW_PASSWORD = "brand-new-password-1";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private MailSender mailSender;
    @Autowired
    private EmailTokenService emailTokenService;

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
    void 가입하면_미인증_이메일과_약관_동의_시각이_저장되고_인증_메일이_한_통_나간다() throws Exception {
        String username = uniqueUsername("mail");
        String email = uniqueEmail();

        client.signup(username, PASSWORD, "  " + email.toUpperCase() + " ", uniqueIp()).andExpect(status().isCreated());

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT email, email_verified_at, terms_agreed_at FROM users WHERE username = ?", username);
        assertThat(row.get("email")).isEqualTo(email);
        assertThat(row.get("email_verified_at")).isNull();
        assertThat(row.get("terms_agreed_at")).isNotNull();
        assertThat(mailsTo(email)).hasSize(1);
        MailMessage mail = mailsTo(email).get(0);
        assertThat(mail.subject()).isEqualTo("[Wavespace] 이메일 인증");
        assertThat(mail.text()).contains("https://app.test/verify-email?token=");
        assertThat(mail.html()).contains("https://app.test/verify-email?token=").doesNotContain("<img");
        // 원문 토큰은 DB에 남지 않음
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM email_tokens WHERE token_hash = ?", Integer.class, tokenOf(mail))).isZero();
    }

    @Test
    void 동의_항목이_하나라도_빠지거나_이메일이_올바르지_않으면_가입은_400이다() throws Exception {
        String email = uniqueEmail();
        for (String missing : List.of("terms", "privacy", "age14")) {
            Map<String, Boolean> agreements = new HashMap<>(AuthTestClient.allAgreements());
            agreements.put(missing, false);
            client.signup(Map.of("username", uniqueUsername("bad"), "password", PASSWORD, "email", email,
                            "agreements", agreements), uniqueIp())
                    .andExpect(status().isBadRequest());
        }
        for (String badEmail : List.of("no-at-sign", "a@b", "공백 @mail.test", "")) {
            client.signup(uniqueUsername("bad"), PASSWORD, badEmail, uniqueIp()).andExpect(status().isBadRequest());
        }
        client.signup(Map.of("username", uniqueUsername("bad"), "password", PASSWORD, "email", email), uniqueIp())
                .andExpect(status().isBadRequest());

        assertThat(mailsTo(email)).isEmpty();
    }

    @Test
    void 인증_링크는_한_번만_쓸_수_있고_인증하면_이메일이_인증됨으로_바뀐다() throws Exception {
        String username = uniqueUsername("mail");
        String email = uniqueEmail();
        client.signup(username, PASSWORD, email, uniqueIp()).andExpect(status().isCreated());
        String token = tokenOf(lastMailTo(email));

        verifyEmail(token).andExpect(status().isNoContent());

        assertThat(jdbcTemplate.queryForObject(
                "SELECT email_verified_at IS NOT NULL FROM users WHERE username = ?", Boolean.class, username)).isTrue();
        verifyEmail(token).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("유효하지 않거나 만료된 링크입니다."));
    }

    @Test
    void 만료되었거나_없는_링크는_같은_400으로_응답한다() throws Exception {
        String email = uniqueEmail();
        client.signup(uniqueUsername("mail"), PASSWORD, email, uniqueIp()).andExpect(status().isCreated());
        String token = tokenOf(lastMailTo(email));
        jdbcTemplate.update("UPDATE email_tokens SET expires_at = TIMESTAMP '2000-01-01 00:00:00' WHERE email = ?", email);

        verifyEmail(token).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("유효하지 않거나 만료된 링크입니다."));
        verifyEmail("not-a-real-token").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("유효하지 않거나 만료된 링크입니다."));
    }

    @Test
    void 인증_메일을_다시_받으면_이전_링크는_무효가_된다() throws Exception {
        String username = uniqueUsername("mail");
        String email = uniqueEmail();
        client.signup(username, PASSWORD, email, uniqueIp()).andExpect(status().isCreated());
        String first = tokenOf(lastMailTo(email));
        Session session = client.login(username);

        resendVerification(session).andExpect(status().isAccepted());
        String second = tokenOf(lastMailTo(email));

        assertThat(second).isNotEqualTo(first);
        verifyEmail(first).andExpect(status().isBadRequest());
        verifyEmail(second).andExpect(status().isNoContent());
        // 이미 인증된 뒤의 재발송은 충돌
        resendVerification(session).andExpect(status().isConflict());
    }

    @Test
    void 다른_계정이_먼저_인증한_주소는_409이고_주소가_비면_같은_링크로_다시_인증할_수_있다() throws Exception {
        String email = uniqueEmail();
        String owner = uniqueUsername("owner");
        String latecomer = uniqueUsername("late");
        client.signup(owner, PASSWORD, email, uniqueIp()).andExpect(status().isCreated());
        verifyEmail(tokenOf(lastMailTo(email))).andExpect(status().isNoContent());

        // 미인증 상태의 중복 가입은 허용되고, 인증 단계에서만 막힘
        mails.clear();
        client.signup(latecomer, PASSWORD, email.toUpperCase(), uniqueIp()).andExpect(status().isCreated());
        String lateToken = tokenOf(lastMailTo(email));
        verifyEmail(lateToken).andExpect(status().isConflict());
        assertThat(jdbcTemplate.queryForObject(
                "SELECT email_verified_at IS NULL FROM users WHERE username = ?", Boolean.class, latecomer)).isTrue();

        // 409로 토큰 사용 처리도 되돌아가 있어 선점 계정이 주소를 놓으면 같은 링크로 인증됨
        jdbcTemplate.update("UPDATE users SET email = NULL, email_verified_at = NULL WHERE username = ?", owner);
        verifyEmail(lateToken).andExpect(status().isNoContent());
    }

    @Test
    void 인증된_이메일로_로그인할_수_있고_미인증_이메일로는_로그인할_수_없다() throws Exception {
        String username = uniqueUsername("mail");
        String email = uniqueEmail();
        client.signup(username, PASSWORD, email, uniqueIp()).andExpect(status().isCreated());

        client.login(email, PASSWORD, uniqueIp()).andExpect(status().isUnauthorized());

        verifyEmail(tokenOf(lastMailTo(email))).andExpect(status().isNoContent());
        client.login(email, PASSWORD, uniqueIp()).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.username").value(username));
        client.login(" " + email.toUpperCase(), PASSWORD, uniqueIp()).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.username").value(username));
        client.login(email, "wrong-password-1", uniqueIp()).andExpect(status().isUnauthorized());
    }

    @Test
    void 로그인_응답과_내_정보에_이메일과_인증_상태가_담긴다() throws Exception {
        String username = uniqueUsername("mail");
        String email = uniqueEmail();
        client.signup(username, PASSWORD, email, uniqueIp()).andExpect(status().isCreated());

        Session before = client.login(username);
        assertThat(before.body().get("user").get("email").asText()).isEqualTo(email);
        assertThat(before.body().get("user").get("emailVerified").asBoolean()).isFalse();
        me(before).andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.emailVerified").value(false));

        verifyEmail(tokenOf(lastMailTo(email))).andExpect(status().isNoContent());
        Session after = client.login(username);
        assertThat(after.body().get("user").get("emailVerified").asBoolean()).isTrue();
        me(after).andExpect(jsonPath("$.emailVerified").value(true));
    }

    @Test
    void 인증된_사용자가_이메일을_바꾸면_새_주소가_인증될_때까지_기존_주소가_유지된다() throws Exception {
        String username = uniqueUsername("mail");
        String oldEmail = uniqueEmail();
        String newEmail = uniqueEmail();
        client.signup(username, PASSWORD, oldEmail, uniqueIp()).andExpect(status().isCreated());
        verifyEmail(tokenOf(lastMailTo(oldEmail))).andExpect(status().isNoContent());
        Session session = client.login(username);

        changeEmail(session, newEmail, "wrong-password-1").andExpect(status().isBadRequest());
        assertThat(mailsTo(newEmail)).isEmpty();

        changeEmail(session, newEmail, PASSWORD).andExpect(status().isAccepted());

        assertThat(mailsTo(newEmail)).hasSize(1);
        me(session).andExpect(jsonPath("$.email").value(oldEmail)).andExpect(jsonPath("$.emailVerified").value(true));
        client.login(oldEmail, PASSWORD, uniqueIp()).andExpect(status().isOk());

        verifyEmail(tokenOf(lastMailTo(newEmail))).andExpect(status().isNoContent());
        me(session).andExpect(jsonPath("$.email").value(newEmail)).andExpect(jsonPath("$.emailVerified").value(true));
        client.login(oldEmail, PASSWORD, uniqueIp()).andExpect(status().isUnauthorized());
        client.login(newEmail, PASSWORD, uniqueIp()).andExpect(status().isOk());
        changeEmail(session, newEmail, PASSWORD).andExpect(status().isConflict());
    }

    @Test
    void 미인증_사용자가_이메일을_바꾸면_바로_교체되고_이전_링크는_무효가_된다() throws Exception {
        String username = uniqueUsername("mail");
        String typo = uniqueEmail();
        String right = uniqueEmail();
        client.signup(username, PASSWORD, typo, uniqueIp()).andExpect(status().isCreated());
        String typoToken = tokenOf(lastMailTo(typo));
        Session session = client.login(username);

        changeEmail(session, right, PASSWORD).andExpect(status().isAccepted());

        me(session).andExpect(jsonPath("$.email").value(right)).andExpect(jsonPath("$.emailVerified").value(false));
        verifyEmail(typoToken).andExpect(status().isBadRequest());
        verifyEmail(tokenOf(lastMailTo(right))).andExpect(status().isNoContent());
    }

    @Test
    void 이메일_변경과_재발송은_로그인이_필요하다() throws Exception {
        mockMvc.perform(put("/api/users/me/email").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"x@mail.test\",\"currentPassword\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/users/me/email/verification")).andExpect(status().isUnauthorized());
    }

    @Test
    void 없는_이메일의_재설정_요청도_202이고_메일은_나가지_않는다() throws Exception {
        String unknown = uniqueEmail();

        requestReset(unknown, uniqueIp()).andExpect(status().isAccepted());

        assertThat(mailsTo(unknown)).isEmpty();
    }

    @Test
    void 인증되지_않은_이메일로는_재설정_메일이_나가지_않는다() throws Exception {
        String email = uniqueEmail();
        client.signup(uniqueUsername("mail"), PASSWORD, email, uniqueIp()).andExpect(status().isCreated());
        mails.clear();

        requestReset(email, uniqueIp()).andExpect(status().isAccepted());

        assertThat(mailsTo(email)).isEmpty();
    }

    @Test
    void 인증된_이메일의_재설정_메일에는_아이디와_링크가_들어_있다() throws Exception {
        VerifiedUser user = signUpVerified("mail");

        requestReset(user.email(), uniqueIp()).andExpect(status().isAccepted());

        MailMessage mail = lastMailTo(user.email());
        assertThat(mail.subject()).isEqualTo("[Wavespace] 아이디·비밀번호 찾기");
        assertThat(mail.text()).contains(user.username()).contains("https://app.test/reset-password?token=");
        assertThat(mail.html()).contains(user.username()).doesNotContain("<img");
    }

    @Test
    void 재설정을_확정하면_비밀번호가_바뀌고_모든_리프레시_토큰이_폐기되며_링크는_한_번만_쓸_수_있다() throws Exception {
        VerifiedUser user = signUpVerified("mail");
        Session first = client.login(user.username());
        Session second = client.login(user.username());
        requestReset(user.email(), uniqueIp()).andExpect(status().isAccepted());
        String token = tokenOf(lastMailTo(user.email()));

        confirmReset(token, NEW_PASSWORD).andExpect(status().isNoContent());

        client.login(user.username(), PASSWORD, uniqueIp()).andExpect(status().isUnauthorized());
        client.login(user.username(), NEW_PASSWORD, uniqueIp()).andExpect(status().isOk());
        client.refresh(first.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        client.refresh(second.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        confirmReset(token, "another-password-1").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("유효하지 않거나 만료된 링크입니다."));
    }

    @Test
    void 약한_새_비밀번호는_400이고_링크는_그대로_쓸_수_있다() throws Exception {
        VerifiedUser user = signUpVerified("mail");
        requestReset(user.email(), uniqueIp()).andExpect(status().isAccepted());
        String token = tokenOf(lastMailTo(user.email()));

        confirmReset(token, "short").andExpect(status().isBadRequest());

        confirmReset(token, NEW_PASSWORD).andExpect(status().isNoContent());
    }

    @Test
    void 재설정_링크는_다시_요청하면_이전_링크가_무효가_되고_만료되면_쓸_수_없다() throws Exception {
        VerifiedUser user = signUpVerified("mail");
        requestReset(user.email(), uniqueIp()).andExpect(status().isAccepted());
        String first = tokenOf(lastMailTo(user.email()));
        requestReset(user.email(), uniqueIp()).andExpect(status().isAccepted());
        String second = tokenOf(lastMailTo(user.email()));

        confirmReset(first, NEW_PASSWORD).andExpect(status().isBadRequest());

        jdbcTemplate.update("UPDATE email_tokens SET expires_at = TIMESTAMP '2000-01-01 00:00:00' WHERE email = ?",
                user.email());
        confirmReset(second, NEW_PASSWORD).andExpect(status().isBadRequest());
        client.login(user.username(), PASSWORD, uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 인증_토큰으로는_재설정할_수_없고_재설정_토큰으로는_인증할_수_없다() throws Exception {
        VerifiedUser user = signUpVerified("mail");
        requestReset(user.email(), uniqueIp()).andExpect(status().isAccepted());
        String resetToken = tokenOf(lastMailTo(user.email()));
        String verifyToken = emailTokenService.issue(userId(user.username()),
                EmailTokenPurpose.VERIFY_EMAIL, user.email());

        confirmReset(verifyToken, NEW_PASSWORD).andExpect(status().isBadRequest());
        verifyEmail(resetToken).andExpect(status().isBadRequest());
    }

    @Test
    void 링크를_보낸_뒤_이메일이_바뀌면_옛_재설정_링크는_쓸_수_없다() throws Exception {
        VerifiedUser user = signUpVerified("mail");
        String newEmail = uniqueEmail();
        requestReset(user.email(), uniqueIp()).andExpect(status().isAccepted());
        String resetToken = tokenOf(lastMailTo(user.email()));

        changeEmail(client.login(user.username()), newEmail, PASSWORD).andExpect(status().isAccepted());
        verifyEmail(tokenOf(lastMailTo(newEmail))).andExpect(status().isNoContent());

        confirmReset(resetToken, NEW_PASSWORD).andExpect(status().isBadRequest());
    }

    @Test
    void 같은_이메일로_재설정을_네_번_요청하면_네_번째는_429다() throws Exception {
        String email = uniqueEmail();

        for (int i = 0; i < 3; i++) {
            requestReset(email, uniqueIp()).andExpect(status().isAccepted());
        }

        requestReset(email, uniqueIp()).andExpect(status().isTooManyRequests());
        requestReset(email.toUpperCase(), uniqueIp()).andExpect(status().isTooManyRequests());
    }

    @Test
    void 같은_IP에서_재설정을_여섯_번_요청하면_여섯_번째는_429다() throws Exception {
        String ip = uniqueIp();

        for (int i = 0; i < 5; i++) {
            requestReset(uniqueEmail(), ip).andExpect(status().isAccepted());
        }

        requestReset(uniqueEmail(), ip).andExpect(status().isTooManyRequests());
    }

    @Test
    void 횟수_제한은_계정_존재_여부와_무관하게_같은_방식으로_걸린다() throws Exception {
        VerifiedUser user = signUpVerified("mail");
        mails.clear();
        String unknown = uniqueEmail();

        // 가입 때 대상 주소 횟수가 한 번 쓰였으므로 존재하는 주소는 두 번까지
        requestReset(user.email(), uniqueIp()).andExpect(status().isAccepted());
        requestReset(user.email(), uniqueIp()).andExpect(status().isAccepted());
        requestReset(user.email(), uniqueIp()).andExpect(status().isTooManyRequests());
        for (int i = 0; i < 3; i++) {
            requestReset(unknown, uniqueIp()).andExpect(status().isAccepted());
        }
        requestReset(unknown, uniqueIp()).andExpect(status().isTooManyRequests());
    }

    @Test
    void 탈퇴하면_이메일과_토큰이_지워지고_같은_이메일로_다시_가입해_인증할_수_있다() throws Exception {
        VerifiedUser user = signUpVerified("mail");
        Session session = client.login(user.username());
        requestReset(user.email(), uniqueIp()).andExpect(status().isAccepted());
        assertThat(tokenCountOf(user.username())).isPositive();

        mockMvc.perform(post("/api/users/me/withdrawal")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\"}"))
                .andExpect(status().is2xxSuccessful());

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT email, email_verified_at FROM users WHERE id = ?", session.body().get("user").get("id").asLong());
        assertThat(row.get("email")).isNull();
        assertThat(row.get("email_verified_at")).isNull();
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM email_tokens WHERE user_id = ?", Integer.class,
                session.body().get("user").get("id").asLong())).isZero();

        String again = uniqueUsername("again");
        mails.clear();
        client.signup(again, PASSWORD, user.email(), uniqueIp()).andExpect(status().isCreated());
        verifyEmail(tokenOf(lastMailTo(user.email()))).andExpect(status().isNoContent());
        client.login(user.email(), PASSWORD, uniqueIp()).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.username").value(again));
    }

    private VerifiedUser signUpVerified(String prefix) throws Exception {
        String username = uniqueUsername(prefix);
        String email = uniqueEmail();
        client.signup(username, PASSWORD, email, uniqueIp()).andExpect(status().isCreated());
        verifyEmail(tokenOf(lastMailTo(email))).andExpect(status().isNoContent());
        return new VerifiedUser(username, email);
    }

    private Long userId(String username) {
        return jdbcTemplate.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
    }

    private int tokenCountOf(String username) {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM email_tokens WHERE user_id = ?", Integer.class, userId(username));
    }

    private List<MailMessage> mailsTo(String email) {
        String normalized = email.trim().toLowerCase();
        return mails.sentMessages().stream().filter(mail -> mail.to().equals(normalized)).toList();
    }

    private MailMessage lastMailTo(String email) {
        List<MailMessage> found = mailsTo(email);
        assertThat(found).as("%s로 보낸 메일", email).isNotEmpty();
        return found.get(found.size() - 1);
    }

    private String tokenOf(MailMessage mail) {
        Matcher matcher = TOKEN_IN_LINK.matcher(mail.text());
        assertThat(matcher.find()).as("메일 본문의 링크").isTrue();
        return matcher.group(1);
    }

    private ResultActions verifyEmail(String token) throws Exception {
        return json(post("/api/auth/email/verify"), Map.of("token", token), uniqueIp());
    }

    private ResultActions requestReset(String email, String ip) throws Exception {
        return json(post("/api/auth/password-reset/request"), Map.of("email", email), ip);
    }

    private ResultActions confirmReset(String token, String newPassword) throws Exception {
        return json(post("/api/auth/password-reset/confirm"), Map.of("token", token, "newPassword", newPassword),
                uniqueIp());
    }

    private ResultActions resendVerification(Session session) throws Exception {
        return mockMvc.perform(post("/api/users/me/email/verification")
                .header(AuthTestClient.IP_HEADER, uniqueIp())
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken()));
    }

    private ResultActions changeEmail(Session session, String email, String currentPassword) throws Exception {
        return mockMvc.perform(put("/api/users/me/email")
                .header(AuthTestClient.IP_HEADER, uniqueIp())
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("email", email, "currentPassword", currentPassword))));
    }

    private ResultActions me(Session session) throws Exception {
        return mockMvc.perform(get("/api/users/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken()));
    }

    private ResultActions json(MockHttpServletRequestBuilder builder,
            Map<String, String> body, String ip) throws Exception {
        return mockMvc.perform(builder
                .header(AuthTestClient.IP_HEADER, ip)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private record VerifiedUser(String username, String email) {
    }
}
