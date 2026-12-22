package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.mail.LoggingMailSender;
import io.github.haengguk.wavespace.mail.MailSender;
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
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static io.github.haengguk.wavespace.support.AuthTestClient.PASSWORD;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueEmail;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueUsername;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 운영 DB에 직접 넣은 이메일 없는 관리자 계정의 이용 범위와, 그 권한을 얻거나 빼앗으려는 시도의 차단
@PostgreSqlIntegrationTest
@TestPropertySource(properties = "app.auth.email-verification-required=true")
class OperatorAccountIntegrationTests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private MailSender mailSender;

    private AuthTestClient client;
    private LoggingMailSender mails;
    private Session operator;
    private Session member;

    @BeforeEach
    void setUp() throws Exception {
        client = new AuthTestClient(mockMvc, objectMapper);
        mails = (LoggingMailSender) mailSender;
        operator = operatorSession();
        member = client.login(verifiedMember("member"));
        mails.clear();
    }

    @AfterEach
    void cleanUp() {
        for (Session session : List.of(operator, member)) {
            Long id = idOf(session);
            jdbc.update("DELETE FROM notifications WHERE recipient_id = ? OR actor_id = ?", id, id);
            jdbc.update("DELETE FROM activities WHERE actor_id = ?", id);
            jdbc.update("DELETE FROM post_comments WHERE post_id IN (SELECT id FROM posts WHERE user_id = ?)", id);
            jdbc.update("DELETE FROM posts WHERE user_id = ?", id);
        }
        jdbc.update("DELETE FROM refresh_tokens");
        jdbc.update("DELETE FROM user_daily_visits");
        jdbc.update("DELETE FROM email_tokens");
    }

    @Test
    void 이메일이_없는_운영자도_공지와_댓글을_쓰고_이름_옆에_운영자로_알린다() throws Exception {
        assertThat(operator.body().get("user").get("emailVerificationPending").asBoolean()).isFalse();
        long noticeId = writePost(operator, true);
        long memberPostId = writePost(member, false);
        comment(operator, memberPostId);

        mockMvc.perform(get("/api/board/" + noticeId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.operator").value(true));
        mockMvc.perform(get("/api/board/" + memberPostId))
                .andExpect(jsonPath("$.operator").value(false));
        mockMvc.perform(get("/api/board/" + memberPostId + "/comments"))
                .andExpect(jsonPath("$..operator").value(hasItem(true)));
        authorized(get("/api/notifications"), member)
                .andExpect(jsonPath("$.items[0].actor.operator").value(true));
        mockMvc.perform(get("/api/users/" + idOf(operator)))
                .andExpect(jsonPath("$.operator").value(true))
                .andExpect(jsonPath("$.role").doesNotExist());
    }

    @Test
    void 운영자는_추천과_회원_목록과_검색과_취향_일치에_나오지_않고_팔로우할_수_없다() throws Exception {
        int operatorId = idOf(operator).intValue();
        jdbc.update("""
                INSERT INTO taste_neighbors (user_id, neighbor_id, overlap_count, gap_half, match_percent, rank_score,
                                             calculated_at)
                VALUES (?, ?, 8, 0.00, 100, 99.00, LOCALTIMESTAMP)
                """, idOf(member), operatorId);
        try {
            authorized(get("/api/users/me/follow-suggestions"), member)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$..id").value(not(hasItem(operatorId))));
            authorized(get("/api/users").param("sort", "taste").header(AuthTestClient.IP_HEADER, uniqueIp()), member)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.items", hasSize(0)));
        } finally {
            jdbc.update("DELETE FROM taste_neighbors WHERE user_id = ?", idOf(member));
        }
        mockMvc.perform(get("/api/users").param("sort", "new").header(AuthTestClient.IP_HEADER, uniqueIp()))
                .andExpect(jsonPath("$.items[*].id").value(not(hasItem(operatorId))));
        for (String path : List.of("/api/users", "/api/users/search")) {
            String body = mockMvc.perform(get(path).param("q", operator.username())
                            .header(AuthTestClient.IP_HEADER, uniqueIp()))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            assertThat(body).doesNotContain(operator.username());
        }
        authorized(get("/api/users/" + operatorId + "/taste-match"), member)
                .andExpect(jsonPath("$.status").value("NONE"));
        authorized(put("/api/users/" + operatorId + "/follow"), member)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("운영자 계정은 팔로우할 수 없습니다."));
    }

    @Test
    void 가입과_정보_변경_요청에_역할을_끼워_넣어도_일반_회원이다() throws Exception {
        String username = uniqueUsername("sneaky");
        Map<String, Object> signup = new HashMap<>(Map.of("username", username, "password", PASSWORD,
                "email", uniqueEmail(), "agreements", AuthTestClient.allAgreements()));
        signup.putAll(Map.of("role", "ADMIN", "admin", true, "operator", true));
        client.signup(signup, uniqueIp());
        authorized(json(put("/api/users/me"), Map.of("bio", "소개", "role", "ADMIN", "operator", true)), member);

        assertThat(jdbc.queryForList("SELECT role FROM users WHERE username IN (?, ?)", String.class, username,
                member.username())).isNotEmpty().containsOnly("USER");
        authorized(get("/api/admin/summary"), member).andExpect(status().isForbidden());
        authorized(json(post("/api/board"), Map.of("title", "가짜 공지", "content", "내용", "notice", true)), member)
                .andExpect(status().isForbidden());
    }

    @Test
    void 관리자_권한은_요청마다_DB에서_확인해_회수하면_같은_토큰이_바로_막힌다() throws Exception {
        authorized(get("/api/admin/summary"), operator).andExpect(status().isOk());

        jdbc.update("UPDATE users SET role = 'USER' WHERE id = ?", idOf(operator));

        authorized(get("/api/admin/summary"), operator).andExpect(status().isForbidden());
    }

    @Test
    void 훔친_토큰으로_관리자에_소셜_계정을_연결할_수_없다() throws Exception {
        authorized(post("/api/users/me/identities/link-ticket"), operator).andExpect(status().isForbidden());
        authorized(post("/api/users/me/identities/link-ticket"), member).andExpect(status().isNoContent());
    }

    @Test
    void 관리자는_인증된_이메일이_있어도_메일로_비밀번호를_재설정할_수_없다() throws Exception {
        String email = uniqueEmail();
        jdbc.update("UPDATE users SET email = ?, email_verified_at = LOCALTIMESTAMP WHERE id = ?", email,
                idOf(operator));

        mockMvc.perform(json(post("/api/auth/password-reset/request"), Map.of("email", email))
                        .header(AuthTestClient.IP_HEADER, uniqueIp()))
                .andExpect(status().is2xxSuccessful());

        assertThat(mails.sentMessages()).noneMatch(mail -> mail.to().equals(email));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM email_tokens WHERE user_id = ? AND purpose = 'RESET_PASSWORD'",
                Integer.class, idOf(operator))).isZero();
    }

    @Test
    void 관리자_비밀번호는_15자_이상이어야_한다() throws Exception {
        changePassword(operator, "short-pass-14c").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("관리자 비밀번호는 15자 이상이어야 합니다."));
        changePassword(member, "short-pass-14c").andExpect(status().isOk());
        changePassword(operator, "long-enough-pass-1").andExpect(status().isOk());
    }

    @Test
    void 관리자_세션은_하루_동안_접속하지_않으면_끝난다() throws Exception {
        // CI는 UTC라, 만료 시각을 저장하는 서비스와 같은 시간대로 비교
        LocalDateTime now = LocalDateTime.now(ClockConfig.SERVICE_ZONE);
        assertThat(expiresAt(operator.refreshToken())).isBetween(now.plusHours(23), now.plusHours(25));
        assertThat(expiresAt(member.refreshToken())).isAfter(now.plusDays(29));

        Session refreshed = client.refreshSession(operator.refreshToken());

        assertThat(expiresAt(refreshed.refreshToken())).isBefore(now.plusHours(25));
    }

    private Session operatorSession() throws Exception {
        String username = client.signUpUser("op");
        jdbc.update("UPDATE users SET role = 'ADMIN', email = NULL, email_verified_at = NULL WHERE username = ?",
                username);
        return client.login(username);
    }

    private String verifiedMember(String prefix) throws Exception {
        String username = client.signUpUser(prefix);
        jdbc.update("UPDATE users SET email_verified_at = LOCALTIMESTAMP WHERE username = ?", username);
        return username;
    }

    private long writePost(Session author, boolean notice) throws Exception {
        JsonNode body = objectMapper.readTree(authorized(json(post("/api/board"),
                Map.of("title", "제목", "content", "내용", "notice", notice)), author)
                .andExpect(status().is2xxSuccessful()).andReturn().getResponse().getContentAsString());
        return body.get("id").asLong();
    }

    private void comment(Session author, long postId) throws Exception {
        authorized(json(post("/api/board/" + postId + "/comments"), Map.of("comment", "댓글")), author)
                .andExpect(status().is2xxSuccessful());
    }

    private ResultActions changePassword(Session session, String password) throws Exception {
        return authorized(json(put("/api/users/me"),
                Map.of("password", password, "currentPassword", PASSWORD)), session);
    }

    private LocalDateTime expiresAt(String refreshToken) throws Exception {
        return jdbc.queryForObject("SELECT expires_at FROM refresh_tokens WHERE token_hash = ?", LocalDateTime.class,
                AuthTestClient.sha256(refreshToken));
    }

    private Long idOf(Session session) {
        return jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, session.username());
    }

    private MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, Map<String, ?> body)
            throws Exception {
        return request.contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request, Session session) throws Exception {
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + session.accessToken()));
    }
}
