package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.mail.LoggingMailSender;
import io.github.haengguk.wavespace.mail.MailMessage;
import io.github.haengguk.wavespace.mail.MailSender;
import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.oauth.HttpCookieOAuth2AuthorizationRequestRepository;
import io.github.haengguk.wavespace.oauth.SocialAuthorizationRequestResolver;
import io.github.haengguk.wavespace.oauth.SocialCookies;
import io.github.haengguk.wavespace.oauth.SocialLoginSuccessHandler;
import io.github.haengguk.wavespace.oauth.SocialProfile;
import io.github.haengguk.wavespace.oauth.SocialProfileExtractor;
import io.github.haengguk.wavespace.oauth.SocialRedirects;
import io.github.haengguk.wavespace.security.AuthCookies;
import io.github.haengguk.wavespace.security.SignedTokenCodec;
import io.github.haengguk.wavespace.services.AuthService;
import io.github.haengguk.wavespace.services.RecentAuthStore;
import io.github.haengguk.wavespace.services.SocialAuthService;
import io.github.haengguk.wavespace.services.SocialSignupTickets;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.AuthTestClient.Session;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static io.github.haengguk.wavespace.support.AuthTestClient.IP_HEADER;
import static io.github.haengguk.wavespace.support.AuthTestClient.ORIGIN;
import static io.github.haengguk.wavespace.support.AuthTestClient.PASSWORD;
import static io.github.haengguk.wavespace.support.AuthTestClient.allAgreements;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueEmail;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueUsername;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 제공자와의 실제 통신 없이, 제공자 응답을 흉내 낸 인증 결과를 성공 처리기에 넣어 로그인·가입·연결·해제를 끝까지 확인
@PostgreSqlIntegrationTest
class SocialAccountIntegrationTests {

    private static final String FRONTEND = "https://app.test";
    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000L);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private MailSender mailSender;
    @Autowired
    private SocialProfileExtractor profileExtractor;
    @Autowired
    private SocialAuthService socialAuthService;
    @Autowired
    private AuthCookies authCookies;
    @Autowired
    private SocialCookies socialCookies;
    @Autowired
    private SocialRedirects redirects;
    @Autowired
    private RecentAuthStore recentAuthStore;
    @Value("${jwt.secret.key}")
    private String jwtSecret;

    private AuthTestClient client;
    private LoggingMailSender mails;
    private SocialLoginSuccessHandler handler;

    @BeforeEach
    void setUp() {
        client = new AuthTestClient(mockMvc, objectMapper);
        mails = (LoggingMailSender) mailSender;
        mails.clear();
        handler = new SocialLoginSuccessHandler(profileExtractor, socialAuthService, authCookies, socialCookies,
                redirects);
    }

    @AfterEach
    void cleanUp() {
        jdbcTemplate.update("DELETE FROM user_identities");
        jdbcTemplate.update("DELETE FROM refresh_tokens");
        jdbcTemplate.update("DELETE FROM user_daily_visits");
        jdbcTemplate.update("DELETE FROM email_tokens");
    }

    @Test
    void 키가_없으면_제공자_목록이_비고_OAuth_경로는_없다() throws Exception {
        mockMvc.perform(get("/api/auth/providers"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/auth/oauth2/authorization/google"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/auth/oauth2/callback/google").param("code", "x").param("state", "y"))
                .andExpect(status().isNotFound());
    }

    @Test
    void 처음_보는_구글_계정은_가입_티켓_쿠키를_받고_아이디만_정해_가입한다() throws Exception {
        String sub = newProviderUserId("g");
        String email = uniqueEmail();

        MockHttpServletResponse callback = callback(google(sub, email, true), "/songs/1", null);

        assertThat(callback.getRedirectedUrl()).isEqualTo(FRONTEND + "/signup/social?next=%2Fsongs%2F1");
        String signupSetCookie = setCookieOf(callback, SocialCookies.SIGNUP_COOKIE);
        assertThat(signupSetCookie).contains("HttpOnly", "SameSite=Strict", "Path=/api/auth/social", "Max-Age=600");
        assertThat(setCookieOf(callback, AuthCookies.REFRESH_COOKIE_NAME)).isNull();
        // 토큰류는 어떤 주소에도 실리지 않음
        assertThat(callback.getRedirectedUrl()).doesNotContain(sub);
        String ticket = callback.getCookie(SocialCookies.SIGNUP_COOKIE).getValue();

        mockMvc.perform(get("/api/auth/social/pending").cookie(new Cookie(SocialCookies.SIGNUP_COOKIE, ticket)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provider").value("google"))
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.suggestedUsername").isNotEmpty());

        String username = uniqueUsername("gsoc");
        MvcResult signup = socialSignup(ticket, username).andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.username").value(username))
                .andExpect(jsonPath("$.user.hasPassword").value(false))
                .andExpect(jsonPath("$.user.emailVerified").value(true))
                .andExpect(jsonPath("$.user.linkedProviders[0]").value("google"))
                .andReturn();

        List<String> setCookies = signup.getResponse().getHeaders(HttpHeaders.SET_COOKIE);
        assertThat(setCookies).anyMatch(value -> value.startsWith("wavespace_rt=") && value.contains("HttpOnly"));
        assertThat(setCookies).anyMatch(value -> value.startsWith("wavespace_social_signup=;") && value.contains("Max-Age=0"));
        Map<String, Object> user = jdbcTemplate.queryForMap(
                "SELECT password, login_id, email, email_verified_at, terms_agreed_at FROM users WHERE username = ?",
                username);
        assertThat(user.get("password")).isNull();
        assertThat(user.get("login_id")).isNull();
        assertThat(user.get("email")).isEqualTo(email);
        assertThat(user.get("email_verified_at")).isNotNull();
        assertThat(user.get("terms_agreed_at")).isNotNull();
        assertThat(mails.sentMessages()).isEmpty();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_identities WHERE provider = 'GOOGLE' AND provider_user_id = ?",
                Integer.class, sub)).isEqualTo(1);

        // 같은 소셜 계정으로 다시 오면 가입 없이 리프레시 쿠키만 받아 로그인
        MockHttpServletResponse again = callback(google(sub, email, true), "/songs/1", null);
        assertThat(again.getRedirectedUrl()).isEqualTo(FRONTEND + "/auth/callback?next=%2Fsongs%2F1");
        String refreshSetCookie = setCookieOf(again, AuthCookies.REFRESH_COOKIE_NAME);
        assertThat(refreshSetCookie).contains("HttpOnly", "SameSite=Strict", "Path=/api/auth");
        assertThat(again.getRedirectedUrl()).doesNotContain(again.getCookie(AuthCookies.REFRESH_COOKIE_NAME).getValue());
        Session refreshed = client.refreshSession(again.getCookie(AuthCookies.REFRESH_COOKIE_NAME).getValue());
        assertThat(refreshed.body().get("user").get("username").asText()).isEqualTo(username);
    }

    @Test
    void 네이버_이메일은_미인증으로_저장하고_인증_메일을_보낸다() throws Exception {
        String email = uniqueEmail();
        String ticket = signupTicketOf(callback(naver(newProviderUserId("n"), email), "/", null));

        String username = uniqueUsername("nsoc");
        socialSignup(ticket, username).andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.emailVerified").value(false))
                .andExpect(jsonPath("$.user.linkedProviders[0]").value("naver"));

        Map<String, Object> user = jdbcTemplate.queryForMap(
                "SELECT email, email_verified_at FROM users WHERE username = ?", username);
        assertThat(user.get("email")).isEqualTo(email);
        assertThat(user.get("email_verified_at")).isNull();
        List<MailMessage> sent = mails.sentMessages().stream().filter(mail -> mail.to().equals(email)).toList();
        assertThat(sent).hasSize(1);
        assertThat(sent.get(0).text()).contains(FRONTEND + "/verify-email?token=");
    }

    @Test
    void 네이버가_이메일을_주지_않으면_이메일_없이_가입한다() throws Exception {
        String ticket = signupTicketOf(callback(naver(newProviderUserId("n"), null), "/", null));

        String username = uniqueUsername("nnomail");
        socialSignup(ticket, username).andExpect(status().isCreated());

        assertThat(jdbcTemplate.queryForObject("SELECT email FROM users WHERE username = ?", String.class, username))
                .isNull();
        assertThat(mails.sentMessages()).isEmpty();
    }

    @Test
    void 이메일이_같아도_기존_계정에_자동으로_연결하지_않고_다른_계정이_인증한_주소는_미인증으로_둔다() throws Exception {
        String email = uniqueEmail();
        String existing = uniqueUsername("exist");
        client.signup(existing, PASSWORD, email, uniqueIp()).andExpect(status().isCreated());
        jdbcTemplate.update("UPDATE users SET email_verified_at = CURRENT_TIMESTAMP WHERE username = ?", existing);

        MockHttpServletResponse callback = callback(google(newProviderUserId("g"), email, true), "/", null);

        // 기존 계정으로 로그인되지 않고 새 가입 티켓이 발급
        assertThat(callback.getRedirectedUrl()).startsWith(FRONTEND + "/signup/social");
        assertThat(setCookieOf(callback, AuthCookies.REFRESH_COOKIE_NAME)).isNull();
        String username = uniqueUsername("dupmail");
        socialSignup(signupTicketOf(callback), username).andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.emailVerified").value(false));

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_identities", Integer.class)).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_identities i JOIN users u ON u.id = i.user_id WHERE u.username = ?",
                Integer.class, existing)).isZero();
        // 인증된 이메일 로그인은 여전히 기존 계정을 가리킴
        assertThat(client.login(email, PASSWORD, uniqueIp()).andExpect(status().isOk()).andReturn()
                .getResponse().getContentAsString()).contains("\"username\":\"" + existing + "\"");
    }

    @Test
    void 만료되었거나_위조된_가입_티켓은_404이고_쿠키를_지운다() throws Exception {
        Clock past = Clock.fixed(Instant.now().minus(Duration.ofHours(1)), ZoneOffset.UTC);
        SocialSignupTickets expiredIssuer = new SocialSignupTickets(new SignedTokenCodec(jwtSecret, past));
        String expired = expiredIssuer.issue(
                new SocialProfile(SocialProvider.GOOGLE, newProviderUserId("g"), null, false), "someone");
        String valid = signupTicketOf(callback(google(newProviderUserId("g"), null, false), "/", null));
        String tampered = valid.substring(0, valid.length() - 3) + (valid.endsWith("AAA") ? "BBB" : "AAA");

        for (String bad : List.of(expired, tampered, "garbage")) {
            mockMvc.perform(get("/api/auth/social/pending").cookie(new Cookie(SocialCookies.SIGNUP_COOKIE, bad)))
                    .andExpect(status().isNotFound())
                    .andExpect(header()
                            .string(HttpHeaders.SET_COOKIE, containsString("Max-Age=0")));
            socialSignup(bad, uniqueUsername("late")).andExpect(status().isNotFound());
        }
        mockMvc.perform(get("/api/auth/social/pending")).andExpect(status().isNotFound());

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_identities", Integer.class)).isZero();
    }

    @Test
    void 소셜_가입은_사용자_이름_중복과_이미_가입된_소셜_계정을_409로_거절한다() throws Exception {
        String taken = client.signUpUser("taken");
        String sub = newProviderUserId("g");
        String ticket = signupTicketOf(callback(google(sub, null, false), "/", null));

        socialSignup(ticket, taken).andExpect(status().isConflict());
        // 대소문자만 다른 이름도 같은 이름으로 취급
        socialSignup(ticket, taken.toUpperCase(Locale.ROOT))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("이미 사용 중인 사용자 이름입니다."));
        String username = uniqueUsername("first");
        socialSignup(ticket, username).andExpect(status().isCreated());
        // 같은 티켓으로 한 번 더 가입하려는 시도
        socialSignup(ticket, uniqueUsername("second")).andExpect(status().isConflict());

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_identities WHERE provider_user_id = ?",
                Integer.class, sub)).isEqualTo(1);
    }

    @Test
    void 소셜_가입_완료는_허용되지_않은_Origin이면_거절한다() throws Exception {
        String ticket = signupTicketOf(callback(google(newProviderUserId("g"), null, false), "/", null));

        mockMvc.perform(post("/api/auth/social/signup")
                        .header(IP_HEADER, uniqueIp())
                        .header(HttpHeaders.ORIGIN, "http://evil.example")
                        .cookie(new Cookie(SocialCookies.SIGNUP_COOKIE, ticket))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(signupBody(uniqueUsername("evil"))))
                .andExpect(status().isForbidden());

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_identities", Integer.class)).isZero();
    }

    @Test
    void 비밀번호_없는_소셜_계정은_아이디와_아무_비밀번호로도_로그인할_수_없고_일반_실패_문구를_받는다() throws Exception {
        String username = socialOnlyUser("g");

        client.login(username, PASSWORD, uniqueIp())
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value(AuthService.LOGIN_FAILED_MESSAGE));
        client.login(username, "", uniqueIp()).andExpect(status().isBadRequest());
    }

    @Test
    void 로그인한_사용자는_티켓을_받아_소셜_계정을_연결하고_이미_연결된_계정은_거절한다() throws Exception {
        Session owner = client.signUpAndLogin("owner");
        Session other = client.signUpAndLogin("other");
        long ownerId = userIdOf(owner.username());
        String sub = newProviderUserId("g");

        MockHttpServletResponse issued = mockMvc.perform(post("/api/users/me/identities/link-ticket")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + owner.accessToken()))
                .andExpect(status().isNoContent())
                .andReturn().getResponse();
        // 티켓은 본문에 싣지 않고 시작 경로로만 가는 Strict 쿠키로 전달
        assertThat(issued.getContentAsString()).isEmpty();
        assertThat(setCookieOf(issued, SocialCookies.INTENT_COOKIE))
                .contains("HttpOnly").contains("SameSite=Strict")
                .contains("Path=/api/auth/oauth2/authorization").contains("Max-Age=120");

        MockHttpServletResponse linked = callback(google(sub, null, false), "/", ownerId);
        assertThat(linked.getRedirectedUrl()).isEqualTo(FRONTEND + "/profile?tab=settings&linked=google");
        assertThat(setCookieOf(linked, AuthCookies.REFRESH_COOKIE_NAME)).isNull();
        assertThat(setCookieOf(linked, SocialCookies.SIGNUP_COOKIE)).isNull();
        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + owner.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasPassword").value(true))
                .andExpect(jsonPath("$.linkedProviders[0]").value("google"));

        // 같은 사용자가 같은 소셜 계정을 다시 연결
        assertThat(callback(google(sub, null, false), "/", ownerId).getRedirectedUrl())
                .isEqualTo(FRONTEND + "/profile?tab=settings&linkError=already");
        // 같은 사용자가 같은 제공자의 다른 소셜 계정을 연결
        assertThat(callback(google(newProviderUserId("g"), null, false), "/", ownerId).getRedirectedUrl())
                .isEqualTo(FRONTEND + "/profile?tab=settings&linkError=already");
        // 다른 사용자가 이미 연결된 소셜 계정을 연결
        assertThat(callback(google(sub, null, false), "/", userIdOf(other.username())).getRedirectedUrl())
                .isEqualTo(FRONTEND + "/profile?tab=settings&linkError=taken");

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_identities", Integer.class)).isEqualTo(1);
    }

    @Test
    void 연결_티켓_발급은_로그인이_필요하고_사용자별_횟수가_제한된다() throws Exception {
        mockMvc.perform(post("/api/users/me/identities/link-ticket"))
                .andExpect(status().isUnauthorized());

        Session session = client.signUpAndLogin("ticket");
        for (int i = 0; i < 10; i++) {
            mockMvc.perform(post("/api/users/me/identities/link-ticket")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken()))
                    .andExpect(status().isNoContent());
        }
        mockMvc.perform(post("/api/users/me/identities/link-ticket")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken()))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void 비밀번호가_있으면_연결을_해제할_수_있고_없는_연결은_404이다() throws Exception {
        Session session = client.signUpAndLogin("unlink");
        callback(google(newProviderUserId("g"), null, false), "/", userIdOf(session.username()));

        mockMvc.perform(delete("/api/users/me/identities/naver").header(HttpHeaders.AUTHORIZATION, bearer(session)))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/users/me/identities/kakao").header(HttpHeaders.AUTHORIZATION, bearer(session)))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/users/me/identities/apple").header(HttpHeaders.AUTHORIZATION, bearer(session)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(delete("/api/users/me/identities/google").header(HttpHeaders.AUTHORIZATION, bearer(session)))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/users/me/identities/google").header(HttpHeaders.AUTHORIZATION, bearer(session)))
                .andExpect(status().isNotFound());

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_identities", Integer.class)).isZero();
    }

    @Test
    void 남는_로그인_수단이_없으면_해제는_409이고_비밀번호를_설정하면_해제할_수_있다() throws Exception {
        String sub = newProviderUserId("g");
        String username = socialOnlyUser(sub);
        Session session = socialSession(sub);

        mockMvc.perform(delete("/api/users/me/identities/google").header(HttpHeaders.AUTHORIZATION, bearer(session)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("비밀번호를 먼저 설정해 주세요."));
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_identities", Integer.class)).isEqualTo(1);

        // 액세스 토큰만으로는 비밀번호를 정할 수 없고 연결된 계정으로 다시 로그인해야 함
        String loginIdBeforeReauth = "early_login_" + System.nanoTime() % 1_000_000_000L;
        mockMvc.perform(put("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"" + NEW_PASSWORD + "\",\"loginId\":\"" + loginIdBeforeReauth + "\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("REAUTH_REQUIRED"));
        long userId = userIdOf(username);
        assertThat(reauthCallback(google(sub, null, false), userId).getRedirectedUrl())
                .isEqualTo(FRONTEND + "/profile?tab=settings&reauth=ok");

        // 로그인 아이디가 없는 계정은 비밀번호를 처음 설정할 때 아이디도 함께 정해야 함
        mockMvc.perform(put("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"" + NEW_PASSWORD + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("비밀번호로 로그인할 때 쓸 아이디를 입력해주세요."));
        String takenLoginId = "taken_login_" + System.nanoTime() % 1_000_000_000L;
        jdbcTemplate.update("INSERT INTO users (login_id, username, password, created_at, signup_method) "
                + "VALUES (?, ?, 'hash', LOCALTIMESTAMP, 'PASSWORD')", takenLoginId, uniqueUsername("other"));
        mockMvc.perform(put("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"" + NEW_PASSWORD + "\",\"loginId\":\"" + takenLoginId + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("이미 사용 중인 아이디입니다."));
        // 실패한 요청은 재인증을 소진하지 않음
        assertThat(recentAuthStore.isRecent(userId)).isTrue();

        // 현재 비밀번호 없이 비밀번호를 "설정"
        String loginId = "set_login_" + System.nanoTime() % 1_000_000_000L;
        mockMvc.perform(put("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"" + NEW_PASSWORD + "\",\"loginId\":\"" + loginId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasPassword").value(true))
                .andExpect(jsonPath("$.loginId").value(loginId));
        assertThat(jdbcTemplate.queryForObject("SELECT password FROM users WHERE username = ?", String.class,
                username)).isNotBlank();
        client.login(loginId, NEW_PASSWORD, uniqueIp()).andExpect(status().isOk());
        client.login(username, NEW_PASSWORD, uniqueIp()).andExpect(status().isUnauthorized());
        assertThat(recentAuthStore.isRecent(userId)).as("성공한 작업이 재인증 소진").isFalse();

        // 비밀번호가 생긴 뒤에는 해제 가능. 이후 비밀번호 변경은 현재 비밀번호를 요구
        mockMvc.perform(delete("/api/users/me/identities/google")
                        .header(HttpHeaders.AUTHORIZATION, bearer(session)))
                .andExpect(status().isNoContent());
        mockMvc.perform(put("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"password\":\"another-password-1\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 연결이_둘이면_비밀번호가_없어도_하나는_해제할_수_있다() throws Exception {
        String googleSub = newProviderUserId("g");
        String username = socialOnlyUser(googleSub);
        Session session = socialSession(googleSub);
        callback(naver(newProviderUserId("n"), null), "/", userIdOf(username));

        mockMvc.perform(delete("/api/users/me/identities/naver").header(HttpHeaders.AUTHORIZATION, bearer(session)))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/users/me/identities/google").header(HttpHeaders.AUTHORIZATION, bearer(session)))
                .andExpect(status().isConflict());
    }

    @Test
    void 비밀번호_없는_소셜_계정은_재인증_뒤_비밀번호_없이_탈퇴하고_연결도_함께_지워진다() throws Exception {
        String sub = newProviderUserId("g");
        String username = socialOnlyUser(sub);
        Session session = socialSession(sub);

        mockMvc.perform(post("/api/users/me/withdrawal").header(HttpHeaders.AUTHORIZATION, bearer(session))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("REAUTH_REQUIRED"));
        reauthCallback(google(sub, null, false), userIdOf(username));

        mockMvc.perform(post("/api/users/me/withdrawal").header(HttpHeaders.AUTHORIZATION, bearer(session))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isNoContent());

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_identities WHERE provider_user_id = ?",
                Integer.class, sub)).isZero();
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users WHERE username = ?", Integer.class,
                username)).isZero();
        // 같은 소셜 계정으로 다시 오면 처음 보는 계정으로 취급
        assertThat(callback(google(sub, null, false), "/", null).getRedirectedUrl())
                .startsWith(FRONTEND + "/signup/social");
    }

    @Test
    void 비밀번호가_있는_계정의_탈퇴는_비밀번호를_계속_확인한다() throws Exception {
        Session session = client.signUpAndLogin("withdraw");

        mockMvc.perform(post("/api/users/me/withdrawal").header(HttpHeaders.AUTHORIZATION, bearer(session))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/users/me/withdrawal").header(HttpHeaders.AUTHORIZATION, bearer(session))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"currentPassword\":\"wrong-password-1\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/users/me/withdrawal").header(HttpHeaders.AUTHORIZATION, bearer(session))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isNoContent());
    }

    @Test
    void 재인증_티켓은_로그인한_비밀번호_없는_계정만_받는다() throws Exception {
        mockMvc.perform(post("/api/users/me/reauth")).andExpect(status().isUnauthorized());

        Session passwordUser = client.signUpAndLogin("pwreauth");
        mockMvc.perform(post("/api/users/me/reauth").header(HttpHeaders.AUTHORIZATION, bearer(passwordUser)))
                .andExpect(status().isBadRequest());

        String sub = newProviderUserId("g");
        socialOnlyUser(sub);
        MockHttpServletResponse issued = mockMvc.perform(post("/api/users/me/reauth")
                        .header(HttpHeaders.AUTHORIZATION, bearer(socialSession(sub))))
                .andExpect(status().isNoContent())
                .andReturn().getResponse();
        assertThat(issued.getContentAsString()).isEmpty();
        assertThat(setCookieOf(issued, SocialCookies.INTENT_COOKIE))
                .contains("HttpOnly").contains("SameSite=Strict")
                .contains("Path=/api/auth/oauth2/authorization").contains("Max-Age=120");
    }

    @Test
    void 재인증은_로그인_쿠키를_주지_않고_다른_소셜_계정이면_거절한다() throws Exception {
        String sub = newProviderUserId("g");
        long userId = userIdOf(socialOnlyUser(sub));
        String strangerSub = newProviderUserId("g");
        long strangerId = userIdOf(socialOnlyUser(strangerSub));

        MockHttpServletResponse mismatch = reauthCallback(google(strangerSub, null, false), userId);
        assertThat(mismatch.getRedirectedUrl()).isEqualTo(FRONTEND + "/profile?tab=settings&reauth=mismatch");
        MockHttpServletResponse unknown = reauthCallback(google(newProviderUserId("g"), null, false), userId);
        assertThat(unknown.getRedirectedUrl()).isEqualTo(FRONTEND + "/profile?tab=settings&reauth=mismatch");
        assertThat(recentAuthStore.isRecent(userId)).isFalse();
        assertThat(recentAuthStore.isRecent(strangerId)).isFalse();

        MockHttpServletResponse confirmed = reauthCallback(google(sub, null, false), userId);
        assertThat(confirmed.getRedirectedUrl()).isEqualTo(FRONTEND + "/profile?tab=settings&reauth=ok");
        assertThat(setCookieOf(confirmed, AuthCookies.REFRESH_COOKIE_NAME)).isNull();
        assertThat(setCookieOf(confirmed, SocialCookies.SIGNUP_COOKIE)).isNull();
        assertThat(recentAuthStore.isRecent(userId)).isTrue();
        assertThat(recentAuthStore.isRecent(strangerId)).isFalse();
    }

    @Test
    void 구글이_알려_준_로그인_시각이_오래되면_재인증을_인정하지_않는다() throws Exception {
        String sub = newProviderUserId("g");
        long userId = userIdOf(socialOnlyUser(sub));

        MockHttpServletResponse stale = reauthCallback(
                google(sub, null, false, Instant.now().minus(Duration.ofMinutes(30))), userId);
        assertThat(stale.getRedirectedUrl()).isEqualTo(FRONTEND + "/profile?tab=settings&reauth=failed");
        assertThat(recentAuthStore.isRecent(userId)).isFalse();

        MockHttpServletResponse fresh = reauthCallback(google(sub, null, false, Instant.now()), userId);
        assertThat(fresh.getRedirectedUrl()).isEqualTo(FRONTEND + "/profile?tab=settings&reauth=ok");
    }

    @Test
    void 정지되었거나_탈퇴한_사용자의_재인증은_실패로_돌려보낸다() throws Exception {
        String sub = newProviderUserId("g");
        String username = socialOnlyUser(sub);
        long userId = userIdOf(username);
        jdbcTemplate.update("UPDATE users SET suspended_until = ?, suspension_reason = '테스트' WHERE username = ?",
                Timestamp.valueOf(LocalDateTime.now().plusDays(7)), username);

        assertThat(reauthCallback(google(sub, null, false), userId).getRedirectedUrl())
                .isEqualTo(FRONTEND + "/profile?tab=settings&reauth=failed");

        jdbcTemplate.update("UPDATE users SET suspended_until = NULL, deleted_at = CURRENT_TIMESTAMP WHERE username = ?",
                username);
        assertThat(reauthCallback(google(sub, null, false), userId).getRedirectedUrl())
                .isEqualTo(FRONTEND + "/profile?tab=settings&reauth=failed");
        assertThat(recentAuthStore.isRecent(userId)).isFalse();
    }

    @Test
    void 탈퇴한_사용자에게_붙은_연결로는_로그인하지_못하고_실패로_돌려보낸다() throws Exception {
        String sub = newProviderUserId("g");
        String username = socialOnlyUser(sub);
        // 탈퇴 처리 중 남은 연결을 가정해 사용자만 탈퇴 상태로 바꿈
        jdbcTemplate.update("UPDATE users SET deleted_at = CURRENT_TIMESTAMP WHERE username = ?", username);

        MockHttpServletResponse response = callback(google(sub, null, false), "/", null);

        assertThat(response.getRedirectedUrl()).isEqualTo(FRONTEND + "/login?oauthError=failed");
        assertThat(setCookieOf(response, AuthCookies.REFRESH_COOKIE_NAME)).isNull();
    }

    @Test
    void 정지된_사용자의_소셜_로그인은_쿠키_없이_정지_안내로_돌려보내고_연결도_막는다() throws Exception {
        String sub = newProviderUserId("g");
        String username = socialOnlyUser(sub);
        jdbcTemplate.update("UPDATE users SET suspended_until = ?, suspension_reason = '테스트' WHERE username = ?",
                Timestamp.valueOf(LocalDateTime.now().plusDays(7)), username);

        MockHttpServletResponse response = callback(google(sub, null, false), "/", null);
        assertThat(response.getRedirectedUrl()).isEqualTo(FRONTEND + "/login?oauthError=suspended");
        assertThat(setCookieOf(response, AuthCookies.REFRESH_COOKIE_NAME)).isNull();

        MockHttpServletResponse link = callback(google(newProviderUserId("g"), null, false), "/", userIdOf(username));
        assertThat(link.getRedirectedUrl()).isEqualTo(FRONTEND + "/profile?tab=settings&linkError=suspended");
    }

    @Test
    void 돌아갈_경로는_콜백_단계에서도_상대_경로만_따른다() throws Exception {
        MockHttpServletResponse response = callback(google(newProviderUserId("g"), null, false),
                "//evil.example/steal", null);

        assertThat(response.getRedirectedUrl()).isEqualTo(FRONTEND + "/signup/social?next=%2F");
    }

    // 소셜 가입을 끝낸 비밀번호 없는 사용자. 가입에 쓴 제공자 식별자는 이후 같은 사용자로 다시 로그인하는 데 쓰임
    private String socialOnlyUser(String providerUserIdOrPrefix) throws Exception {
        String sub = providerUserIdOrPrefix.length() <= 2 ? newProviderUserId(providerUserIdOrPrefix)
                : providerUserIdOrPrefix;
        String username = uniqueUsername("sonly");
        String ticket = signupTicketOf(callback(google(sub, null, false), "/", null));
        socialSignup(ticket, username).andExpect(status().isCreated());
        return username;
    }

    private Session socialSession(String sub) throws Exception {
        MockHttpServletResponse response = callback(google(sub, null, false), "/", null);
        String refresh = response.getCookie(AuthCookies.REFRESH_COOKIE_NAME).getValue();
        return client.refreshSession(refresh);
    }

    private ResultActions socialSignup(String ticket, String username) throws Exception {
        return mockMvc.perform(post("/api/auth/social/signup")
                .header(IP_HEADER, uniqueIp())
                .header(HttpHeaders.ORIGIN, ORIGIN)
                .header(HttpHeaders.USER_AGENT, "SocialTest/1.0")
                .cookie(new Cookie(SocialCookies.SIGNUP_COOKIE, ticket))
                .contentType(MediaType.APPLICATION_JSON)
                .content(signupBody(username)));
    }

    private String signupBody(String username) throws Exception {
        return objectMapper.writeValueAsString(Map.of("username", username, "agreements", allAgreements()));
    }

    private String signupTicketOf(MockHttpServletResponse callback) {
        Cookie cookie = callback.getCookie(SocialCookies.SIGNUP_COOKIE);
        assertThat(cookie).as("가입 티켓 쿠키").isNotNull();
        return cookie.getValue();
    }

    // 제공자 인증을 마치고 돌아온 요청을 흉내 내 성공 처리기를 호출
    private MockHttpServletResponse callback(OAuth2AuthenticationToken authentication, String next, Long linkUserId)
            throws Exception {
        return callback(authentication, next, SocialAuthorizationRequestResolver.LINK_USER_ATTRIBUTE, linkUserId);
    }

    private MockHttpServletResponse reauthCallback(OAuth2AuthenticationToken authentication, Long reauthUserId)
            throws Exception {
        return callback(authentication, "/", SocialAuthorizationRequestResolver.REAUTH_USER_ATTRIBUTE, reauthUserId);
    }

    private MockHttpServletResponse callback(OAuth2AuthenticationToken authentication, String next,
            String userAttribute, Long userId) throws Exception {
        OAuth2AuthorizationRequest loaded = OAuth2AuthorizationRequest.authorizationCode()
                .authorizationUri("https://provider.test/authorize")
                .clientId("client")
                .attributes(attributes -> {
                    attributes.put(SocialAuthorizationRequestResolver.NEXT_ATTRIBUTE, next);
                    if (userId != null) {
                        attributes.put(userAttribute, String.valueOf(userId));
                    }
                })
                .build();
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader(HttpHeaders.USER_AGENT, "SocialTest/1.0");
        request.setAttribute(HttpCookieOAuth2AuthorizationRequestRepository.LOADED_REQUEST_ATTRIBUTE, loaded);
        MockHttpServletResponse response = new MockHttpServletResponse();
        handler.onAuthenticationSuccess(request, response, authentication);
        return response;
    }

    private static String setCookieOf(MockHttpServletResponse response, String name) {
        return response.getHeaders(HttpHeaders.SET_COOKIE).stream()
                .filter(value -> value.startsWith(name + "="))
                .findFirst().orElse(null);
    }

    private static OAuth2AuthenticationToken google(String sub, String email, boolean emailVerified) {
        return google(sub, email, emailVerified, null);
    }

    private static OAuth2AuthenticationToken google(String sub, String email, boolean emailVerified, Instant authTime) {
        Map<String, Object> claims = new HashMap<>();
        claims.put("iss", "https://accounts.google.com");
        claims.put("sub", sub);
        if (authTime != null) {
            claims.put("auth_time", authTime);
        }
        if (email != null) {
            claims.put("email", email);
            claims.put("email_verified", emailVerified);
        }
        OidcIdToken idToken = new OidcIdToken("token-value", Instant.now(), Instant.now().plusSeconds(60), claims);
        return new OAuth2AuthenticationToken(new DefaultOidcUser(AuthorityUtils.NO_AUTHORITIES, idToken, "sub"),
                List.of(), "google");
    }

    private static OAuth2AuthenticationToken naver(String id, String email) {
        Map<String, Object> response = new HashMap<>();
        response.put("id", id);
        if (email != null) {
            response.put("email", email);
        }
        return new OAuth2AuthenticationToken(
                new DefaultOAuth2User(AuthorityUtils.NO_AUTHORITIES, Map.of("response", response), "response"),
                List.of(), "naver");
    }

    private static String newProviderUserId(String prefix) {
        return prefix + "-" + SEQUENCE.incrementAndGet();
    }

    private static String bearer(Session session) {
        return "Bearer " + session.accessToken();
    }

    private long userIdOf(String username) {
        return jdbcTemplate.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
    }

    private static final String NEW_PASSWORD = "brand-new-password-1";
}
