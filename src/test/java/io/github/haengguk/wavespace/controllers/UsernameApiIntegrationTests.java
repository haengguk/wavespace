package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.AuthTestClient.Session;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static io.github.haengguk.wavespace.support.AuthTestClient.PASSWORD;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueUsername;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class UsernameApiIntegrationTests {

    private static final String RESERVED_MESSAGE = "사용할 수 없는 사용자 이름입니다.";
    private static final String TAKEN_MESSAGE = "이미 사용 중인 사용자 이름입니다.";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;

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
    void 사용자_이름을_바꾸면_공개_프로필에_바로_보이고_이전_이름은_풀린다() throws Exception {
        Session session = client.signUpAndLogin("rename");
        long userId = myId(session);
        String newName = uniqueUsername("renamed");
        LocalDateTime before = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);

        changeUsername(session, newName)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(newName))
                .andExpect(jsonPath("$.loginId").value(session.username()));

        LocalDateTime changeableAt = LocalDateTime.parse(objectMapper.readTree(
                me(session).andReturn().getResponse().getContentAsString()).get("usernameChangeableAt").asText());
        assertThat(changeableAt).isAfterOrEqualTo(before.plusDays(14))
                .isBefore(LocalDateTime.now(clock).plusDays(14).plusMinutes(1));
        mockMvc.perform(get("/api/users/" + userId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(newName));
        // 로그인 아이디는 그대로라 같은 아이디로 계속 로그인
        client.login(session.username(), PASSWORD, uniqueIp()).andExpect(status().isOk());
        client.signup(session.username(), PASSWORD, uniqueIp()).andExpect(status().isConflict());
        signupWith("freed_" + System.nanoTime() % 1_000_000_000L, session.username())
                .andExpect(status().isCreated());
    }

    @Test
    void 사용자_이름은_14일에_한_번만_바꿀_수_있다() throws Exception {
        Session session = client.signUpAndLogin("interval");
        long userId = myId(session);
        me(session).andExpect(jsonPath("$.usernameChangeableAt").value(nullValue()));

        changeUsername(session, uniqueUsername("first")).andExpect(status().isOk());
        changeUsername(session, uniqueUsername("second"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("사용자 이름은 14일에 한 번만 바꿀 수 있습니다."));

        jdbcTemplate.update("UPDATE users SET username_changed_at = ? WHERE id = ?",
                LocalDateTime.now(clock).minusDays(14).minusMinutes(1), userId);
        String third = uniqueUsername("third");
        changeUsername(session, third)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(third));
    }

    @Test
    void 대소문자만_바꾸는_것도_변경이고_같은_이름은_거절한다() throws Exception {
        Session session = client.signUpAndLogin("casefix");

        changeUsername(session, session.username())
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("지금 쓰고 있는 사용자 이름입니다."));
        String upper = session.username().toUpperCase(Locale.ROOT);
        changeUsername(session, upper)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(upper))
                .andExpect(jsonPath("$.usernameChangeableAt").isNotEmpty());
    }

    @Test
    void 다른_회원의_이름과_예약어와_형식에_맞지_않는_이름으로는_바꿀_수_없다() throws Exception {
        String taken = client.signUpUser("owner");
        Session session = client.signUpAndLogin("changer");

        changeUsername(session, taken.toUpperCase(Locale.ROOT))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value(TAKEN_MESSAGE));
        for (String reserved : List.of("Admin", "운영자", "wavespace", "ME")) {
            changeUsername(session, reserved)
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(RESERVED_MESSAGE));
        }
        changeUsername(session, "with space")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", startsWith("사용자 이름은 2~20자")));
        // 실패한 시도는 변경 간격에 들어가지 않음
        me(session).andExpect(jsonPath("$.usernameChangeableAt").value(nullValue()));
    }

    @Test
    void 가입에서도_예약어는_쓸_수_없다() throws Exception {
        client.signup("관리자", PASSWORD, uniqueIp())
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(RESERVED_MESSAGE));
        signupWith("reserved_" + System.nanoTime() % 1_000_000_000L, "SUPPORT")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(RESERVED_MESSAGE));
    }

    @Test
    void 사용_가능_확인은_형식_예약어_중복을_알려_주고_로그인_아이디는_드러내지_않는다() throws Exception {
        long n = System.nanoTime() % 1_000_000_000L;
        String hiddenLoginId = "hidden_" + n;
        String shownName = "Shown_" + n;
        signupWith(hiddenLoginId, shownName).andExpect(status().isCreated());

        availability(uniqueUsername("free"), null)
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.reason").value(nullValue()));
        availability(shownName.toLowerCase(Locale.ROOT), null)
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.reason").value("TAKEN"))
                .andExpect(jsonPath("$.message").value(TAKEN_MESSAGE));
        availability("Root", null)
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.reason").value("RESERVED"));
        availability("a", null)
                .andExpect(jsonPath("$.available").value(false))
                .andExpect(jsonPath("$.reason").value("INVALID"));
        availability(null, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reason").value("INVALID"));
        // 사용자 이름과 다른 로그인 아이디는 확인 대상이 아님
        availability(hiddenLoginId, null).andExpect(jsonPath("$.available").value(true));

        // 로그인했으면 본인 이름은 대소문자가 달라도 사용 가능
        Session session = client.login(hiddenLoginId);
        availability(shownName.toUpperCase(Locale.ROOT), session)
                .andExpect(jsonPath("$.available").value(true));
    }

    private ResultActions changeUsername(Session session, String username) throws Exception {
        return mockMvc.perform(put("/api/users/me/username")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken())
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("username", username))));
    }

    private ResultActions availability(String username, Session session) throws Exception {
        var request = get("/api/users/username-availability").header(AuthTestClient.IP_HEADER, uniqueIp());
        if (username != null) {
            request.param("username", username);
        }
        if (session != null) {
            request.header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken());
        }
        return mockMvc.perform(request).andExpect(status().isOk());
    }

    private ResultActions me(Session session) throws Exception {
        return mockMvc.perform(get("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken()))
                .andExpect(status().isOk());
    }

    private long myId(Session session) throws Exception {
        return objectMapper.readTree(me(session).andReturn().getResponse().getContentAsString()).get("id").asLong();
    }

    private ResultActions signupWith(String loginId, String username) throws Exception {
        return client.signup(Map.of("loginId", loginId, "username", username, "password", PASSWORD,
                "email", AuthTestClient.uniqueEmail(), "agreements", AuthTestClient.allAgreements()), uniqueIp());
    }
}
