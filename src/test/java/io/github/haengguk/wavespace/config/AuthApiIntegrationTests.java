package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.AuthTestClient.Session;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import static io.github.haengguk.wavespace.support.AuthTestClient.ORIGIN;
import static io.github.haengguk.wavespace.support.AuthTestClient.PASSWORD;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueUsername;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class AuthApiIntegrationTests {

    private static final String PROTECTED_PATH = "/api/users/me/reviews";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private JdbcTemplate jdbcTemplate;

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
    void 가입은_201과_아이디를_본문으로_돌려준다() throws Exception {
        String username = uniqueUsername("auth");

        client.signup(username, PASSWORD, uniqueIp())
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value(username));
    }

    @Test
    void 로그인은_토큰을_응답_본문으로_내려주고_헤더에는_싣지_않는다() throws Exception {
        String username = client.signUpUser("auth");

        MvcResult result = client.login(username, PASSWORD, uniqueIp())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(900))
                .andExpect(header().doesNotExist(HttpHeaders.AUTHORIZATION))
                .andReturn();

        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        assertThat(body.get("accessToken").asText()).isNotBlank();
    }

    @Test
    void 로그인_응답의_user에는_id_아이디_온보딩_여부와_이메일_인증_상태가_담긴다() throws Exception {
        Session session = client.signUpAndLogin("auth");
        JsonNode user = session.body().get("user");

        List<String> fields = new ArrayList<>();
        user.fieldNames().forEachRemaining(fields::add);
        assertThat(fields).containsExactlyInAnyOrder("id", "username", "role", "onboardingCompleted", "email",
                "emailVerified", "hasPassword", "linkedProviders", "avatarPath", "emailVerificationPending");
        assertThat(user.get("role").asText()).isEqualTo("USER");
        assertThat(user.get("username").asText()).isEqualTo(session.username());
        assertThat(user.get("id").asLong()).isEqualTo(userRepository.findByUsername(session.username()).orElseThrow().getId());
        assertThat(user.get("onboardingCompleted").asBoolean()).isFalse();
    }

    @Test
    void 온보딩을_마친_사용자의_로그인_응답은_onboardingCompleted가_true다() throws Exception {
        Session first = client.signUpAndLogin("auth");
        mockMvc.perform(post("/api/users/me/onboarding/complete")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + first.accessToken()))
                .andExpect(status().isNoContent());

        Session second = client.login(first.username());

        assertThat(second.body().get("user").get("onboardingCompleted").asBoolean()).isTrue();
    }

    @Test
    void 액세스_토큰은_15분_뒤_만료된다() throws Exception {
        Session session = client.signUpAndLogin("auth");

        Claims claims = jwtUtil.getUserInfoFromToken(session.accessToken());

        assertThat(claims.getExpiration().getTime() - claims.getIssuedAt().getTime()).isEqualTo(15 * 60 * 1000L);
    }

    @Test
    void Bearer_토큰으로_보호된_API를_호출할_수_있다() throws Exception {
        String token = client.signUpAndLogin("auth").accessToken();

        mockMvc.perform(get(PROTECTED_PATH).header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(get(PROTECTED_PATH).header(HttpHeaders.AUTHORIZATION, "bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void 접두어가_없는_토큰은_인증되지_않는다() throws Exception {
        String token = client.signUpAndLogin("auth").accessToken();

        mockMvc.perform(get(PROTECTED_PATH).header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void 변조되거나_엉터리인_토큰은_401이다() throws Exception {
        String token = client.signUpAndLogin("auth").accessToken();
        String tampered = token.substring(0, token.length() - 2) + (token.endsWith("aa") ? "bb" : "aa");

        mockMvc.perform(get(PROTECTED_PATH).header(HttpHeaders.AUTHORIZATION, "Bearer " + tampered))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get(PROTECTED_PATH).header(HttpHeaders.AUTHORIZATION, "Bearer not-a-token"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get(PROTECTED_PATH).header(HttpHeaders.AUTHORIZATION, "Bearer "))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 공개_API는_잘못된_토큰이_있어도_조회할_수_있다() throws Exception {
        mockMvc.perform(get("/api/reviews").header(HttpHeaders.AUTHORIZATION, "Bearer not-a-token"))
                .andExpect(status().isOk());
    }

    @Test
    void 허용된_출처의_사전_요청은_Authorization_헤더와_자격_증명을_허용한다() throws Exception {
        mockMvc.perform(options("/api/auth/refresh")
                        .header(HttpHeaders.ORIGIN, ORIGIN)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization,content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, ORIGIN))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"));
    }

    @Test
    void 허용되지_않은_출처나_헤더의_사전_요청은_거절한다() throws Exception {
        mockMvc.perform(options(PROTECTED_PATH)
                        .header(HttpHeaders.ORIGIN, "http://evil.example")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
                .andExpect(status().isForbidden());

        mockMvc.perform(options(PROTECTED_PATH)
                        .header(HttpHeaders.ORIGIN, ORIGIN)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "x-custom-header"))
                .andExpect(status().isForbidden());
    }

    @Test
    void 허용된_출처의_실제_응답은_Retry_After를_읽을_수_있게_노출한다() throws Exception {
        String username = client.signUpUser("auth");

        mockMvc.perform(post("/api/auth/login")
                        .header(AuthTestClient.IP_HEADER, uniqueIp())
                        .header(HttpHeaders.ORIGIN, ORIGIN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, "Retry-After"));
    }

    @Test
    void 사용자_이름은_2에서_20자의_한글_영문_숫자_밑줄만_가입할_수_있다() throws Exception {
        String message = "사용자 이름은 2~20자의 한글, 영문, 숫자, 밑줄(_)만 사용할 수 있습니다.";
        List<String> invalid = List.of("a", "a".repeat(21), "with-hyphen", "with space", "dot.name", "이모지😀이름",
                "ㅋㅋㅋ", "email@name");
        for (String username : invalid) {
            client.signup(username, PASSWORD, uniqueIp())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                    .andExpect(jsonPath("$.message").value(message));
        }

        String suffix = String.valueOf(System.nanoTime() % 1_000_000L);
        for (String username : List.of("음악듣는고양이" + suffix, "Name_" + suffix, "ab" + suffix)) {
            client.signup(username, PASSWORD, uniqueIp()).andExpect(status().isCreated());
        }
    }

    @Test
    void 비밀번호는_8에서_72자만_가입할_수_있다() throws Exception {
        String message = "비밀번호는 8~72자로 입력해주세요.";
        for (String password : List.of("1234567", "a".repeat(73))) {
            client.signup(uniqueUsername("pw"), password, uniqueIp())
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(message));
        }

        for (String password : List.of("12345678", "a".repeat(72))) {
            client.signup(uniqueUsername("pw"), password, uniqueIp()).andExpect(status().isCreated());
        }
    }

    @Test
    void 한글_비밀번호는_72바이트를_넘으면_거절한다() throws Exception {
        // 한글 한 글자는 3바이트라 24자가 72바이트
        client.signup(uniqueUsername("pw"), "가".repeat(24), uniqueIp()).andExpect(status().isCreated());
        client.signup(uniqueUsername("pw"), "가".repeat(25), uniqueIp())
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("비밀번호는 8~72자로 입력해주세요."));
    }

    @Test
    void 비밀번호_변경에도_같은_규칙이_적용된다() throws Exception {
        Session session = client.signUpAndLogin("auth");

        mockMvc.perform(put("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\":\"" + PASSWORD + "\",\"password\":\"short\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("비밀번호는 8~72자로 입력해주세요."));

        mockMvc.perform(put("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bio\":\"소개만 수정\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void 규칙_이전에_만든_짧은_비밀번호와_하이픈_아이디도_로그인할_수_있다() throws Exception {
        String legacyName = "legacy-" + System.nanoTime();
        userRepository.save(new User(legacyName, passwordEncoder.encode("1234")));

        client.login(legacyName, "1234", uniqueIp())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.username").value(legacyName));
    }

    @Test
    void 가입은_로그인_아이디와_사용자_이름을_따로_받고_로그인은_로그인_아이디로만_된다() throws Exception {
        long n = System.nanoTime() % 1_000_000_000L;
        String loginId = "split_login_" + n;
        String username = "Split_" + n;

        signupWith(loginId, username)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value(username));

        loginWithLoginIdKey(loginId.toUpperCase(Locale.ROOT), PASSWORD)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.username").value(username));
        client.login(username, PASSWORD, uniqueIp()).andExpect(status().isUnauthorized());
        Session session = client.login(loginId);
        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.loginId").value(loginId))
                .andExpect(jsonPath("$.username").value(username));
    }

    @Test
    void 로그인_아이디와_사용자_이름은_각각_대소문자_구분_없이_중복을_막는다() throws Exception {
        long n = System.nanoTime() % 1_000_000_000L;
        String legacyLoginId = "Legacy_Login_" + n;
        String username = "Taken_" + n;
        userRepository.save(new User(legacyLoginId, username, passwordEncoder.encode(PASSWORD)));

        signupWith(legacyLoginId.toLowerCase(Locale.ROOT), "fresh_" + n)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("이미 사용 중인 아이디입니다."));
        signupWith("fresh_login_" + n, username.toLowerCase(Locale.ROOT))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("이미 사용 중인 사용자 이름입니다."));
    }

    @Test
    void 로그인_아이디를_보내지_않는_이전_가입_요청은_사용자_이름을_로그인_아이디로_쓴다() throws Exception {
        String username = client.signUpUser("compat");

        assertThat(jdbcTemplate.queryForObject("SELECT login_id FROM users WHERE username = ?", String.class,
                username)).isEqualTo(username);
        loginWithLoginIdKey(username, PASSWORD).andExpect(status().isOk());
    }

    @Test
    void 새_로그인_아이디는_4에서_30자의_영문_소문자_숫자_밑줄만_받는다() throws Exception {
        String message = "아이디는 4~30자의 영문 소문자, 숫자, 밑줄(_)만 사용할 수 있습니다.";
        for (String loginId : List.of("abc", "a".repeat(31), "Upper_case", "한글아이디", "with-hyphen", "a@b.test")) {
            signupWith(loginId, uniqueUsername("fmt"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(message));
        }
    }

    @Test
    void 공개된_사용자_이름으로_실패를_쌓아도_로그인_아이디는_잠기지_않는다() throws Exception {
        long n = System.nanoTime() % 1_000_000_000L;
        String loginId = "lock_login_" + n;
        String username = "Lock_" + n;
        userRepository.save(new User(loginId, username, passwordEncoder.encode(PASSWORD)));

        for (int attempt = 0; attempt < 6; attempt++) {
            client.login(username, "wrong-password-1", uniqueIp());
        }

        loginWithLoginIdKey(loginId, PASSWORD).andExpect(status().isOk());
    }

    @Test
    void 로그인_실패_문구는_없는_아이디_틀린_비밀번호_탈퇴_계정이_모두_같다() throws Exception {
        String username = client.signUpUser("auth");
        User withdrawn = userRepository.save(new User("gone_" + System.nanoTime(), passwordEncoder.encode(PASSWORD)));
        withdrawn.withdraw(passwordEncoder.encode("unusable"));
        userRepository.save(withdrawn);

        Set<String> messages = new HashSet<>();
        for (MvcResult result : List.of(
                client.login("nobody_" + System.nanoTime(), PASSWORD, uniqueIp()).andReturn(),
                client.login(username, "wrong-password-1", uniqueIp()).andReturn(),
                client.login(withdrawn.getUsername(), PASSWORD, uniqueIp()).andReturn())) {
            assertThat(result.getResponse().getStatus()).isEqualTo(401);
            messages.add(objectMapper.readTree(result.getResponse().getContentAsString()).get("message").asText());
        }

        assertThat(messages).containsExactly("아이디 또는 비밀번호가 올바르지 않습니다.");
    }

    private ResultActions signupWith(String loginId, String username) throws Exception {
        return client.signup(Map.of("loginId", loginId, "username", username, "password", PASSWORD,
                "email", AuthTestClient.uniqueEmail(), "agreements", AuthTestClient.allAgreements()), uniqueIp());
    }

    private ResultActions loginWithLoginIdKey(String loginId, String password) throws Exception {
        return mockMvc.perform(post("/api/auth/login")
                .header(AuthTestClient.IP_HEADER, uniqueIp())
                .header(HttpHeaders.ORIGIN, ORIGIN)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("loginId", loginId, "password", password))));
    }
}
