package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.AdminReportQueue;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.AdminReportService;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.AuthTestClient.Session;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static io.github.haengguk.wavespace.support.AuthTestClient.ORIGIN;
import static io.github.haengguk.wavespace.support.AuthTestClient.PASSWORD;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.endsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class AdminReportApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private AdminReportService adminReportService;
    @Autowired
    private EntityManagerFactory entityManagerFactory;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private AuthTestClient client;
    private Session author;
    private Long authorId;
    private Long adminId;
    private String adminToken;
    private String authorToken;

    @BeforeEach
    void setUp() throws Exception {
        // 목록 순서와 묶음 수를 확인하므로 다른 테스트가 남긴 신고 없이 시작
        jdbcTemplate.update("DELETE FROM reports");
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        client = new AuthTestClient(mockMvc, objectMapper);
        author = client.signUpAndLogin("rauthor");
        authorId = userIdOf(author.username());
        authorToken = author.accessToken();
        User admin = newUser("radmin");
        makeAdmin(admin.getId());
        adminId = admin.getId();
        adminToken = jwtUtil.createJwtToken(adminId);
    }

    // 다른 테스트가 사용자 테이블을 비울 수 있도록 사용자를 참조하는 행 정리
    @AfterEach
    void tearDown() {
        jdbcTemplate.update("DELETE FROM reports");
        jdbcTemplate.update("DELETE FROM refresh_tokens");
        jdbcTemplate.update("DELETE FROM user_daily_visits");
        jdbcTemplate.update("DELETE FROM admin_audit_logs");
        jdbcTemplate.update("DELETE FROM email_tokens");
    }

    @Test
    void 관리자_API는_DB의_역할로_권한을_가르고_일반_사용자는_403이다() throws Exception {
        mockMvc.perform(withToken(get("/api/admin/summary"), authorToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mockMvc.perform(withToken(get("/api/admin/reports"), authorToken)).andExpect(status().isForbidden());

        mockMvc.perform(withToken(get("/api/admin/summary"), adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pendingTargets").value(0));
        // 로그인 응답과 /me에 역할이 실림
        mockMvc.perform(withToken(get("/api/users/me"), adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("ADMIN"));
        assertThat(author.body().get("user").get("role").asText()).isEqualTo("USER");

        // 역할을 되돌리면 같은 토큰으로도 바로 403
        jdbcTemplate.update("UPDATE users SET role = 'USER' WHERE id = ?", adminId);
        mockMvc.perform(withToken(get("/api/admin/summary"), adminToken)).andExpect(status().isForbidden());
    }

    @Test
    void 같은_대상의_신고는_한_묶음으로_보이고_한_번에_처리된다() throws Exception {
        long trackId = nextTrackId();
        long reviewId = createReview(authorToken, trackId, 3, "  신고될 리뷰 본문  ");
        long postId = createPost(authorToken);
        String first = reporterToken("rep1");
        String second = reporterToken("rep2");
        String third = reporterToken("rep3");
        report(first, "REVIEW", reviewId, "ABUSE", "욕설이 있습니다.").andExpect(status().isCreated());
        report(second, "REVIEW", reviewId, "ABUSE", null).andExpect(status().isCreated());
        report(third, "REVIEW", reviewId, "SPAM", null).andExpect(status().isCreated());
        report(first, "POST", postId, "OTHER", null).andExpect(status().isCreated());

        mockMvc.perform(withToken(get("/api/admin/summary"), adminToken))
                .andExpect(jsonPath("$.pendingTargets").value(2));
        mockMvc.perform(withToken(get("/api/admin/reports?status=RECEIVED"), adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[0].targetType").value("REVIEW"))
                .andExpect(jsonPath("$.items[0].targetId").value(reviewId))
                .andExpect(jsonPath("$.items[0].reportCount").value(3))
                .andExpect(jsonPath("$.items[0].reasons.ABUSE").value(2))
                .andExpect(jsonPath("$.items[0].reasons.SPAM").value(1))
                .andExpect(jsonPath("$.items[0].status").value("RECEIVED"))
                .andExpect(jsonPath("$.items[0].target.preview").value("신고될 리뷰 본문"))
                .andExpect(jsonPath("$.items[0].target.title").value("Test Song " + trackId))
                .andExpect(jsonPath("$.items[0].target.path").value("/reviews/" + reviewId))
                .andExpect(jsonPath("$.items[0].target.deleted").value(false))
                .andExpect(jsonPath("$.items[0].target.author.id").value(authorId))
                .andExpect(jsonPath("$.items[0].target.author.username").value(author.username()))
                .andExpect(jsonPath("$.items[0].reports.length()").value(3))
                .andExpect(jsonPath("$.items[0].reports[0].reason").value("ABUSE"))
                .andExpect(jsonPath("$.items[0].reports[0].details").value("욕설이 있습니다."))
                .andExpect(jsonPath("$.items[0].reports[0].reporter.username").isNotEmpty())
                .andExpect(jsonPath("$.items[0].handling").doesNotExist())
                .andExpect(jsonPath("$.items[1].targetType").value("POST"))
                .andExpect(jsonPath("$.items[1].target.path").value("/board/" + postId));

        act("REVIEW", reviewId, "DISMISS", "  정상 리뷰  ", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.handledReports").value(3))
                .andExpect(jsonPath("$.status").value("DISMISSED"))
                .andExpect(jsonPath("$.authorSuspendedUntil").doesNotExist());

        assertThat(jdbcTemplate.queryForObject("""
                SELECT COUNT(DISTINCT handled_at) FROM reports
                WHERE target_type = 'REVIEW' AND target_id = ? AND status = 'DISMISSED' AND action = 'DISMISS'
                  AND handled_by = ? AND admin_note = '정상 리뷰'
                """, Integer.class, reviewId, adminId)).isEqualTo(1);
        mockMvc.perform(withToken(get("/api/admin/summary"), adminToken))
                .andExpect(jsonPath("$.pendingTargets").value(1));
        mockMvc.perform(withToken(get("/api/admin/reports"), adminToken))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].targetType").value("POST"));
        mockMvc.perform(withToken(get("/api/admin/reports?status=HANDLED"), adminToken))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].targetId").value(reviewId))
                .andExpect(jsonPath("$.items[0].reportCount").value(3))
                .andExpect(jsonPath("$.items[0].status").value("DISMISSED"))
                .andExpect(jsonPath("$.items[0].handling.action").value("DISMISS"))
                .andExpect(jsonPath("$.items[0].handling.note").value("정상 리뷰"))
                .andExpect(jsonPath("$.items[0].handling.handledBy.id").value(adminId))
                .andExpect(jsonPath("$.items[0].handling.handledAt").isNotEmpty());
        // 기각된 리뷰는 그대로 남음
        mockMvc.perform(get("/api/reviews/" + reviewId)).andExpect(status().isOk());

        // 이미 처리한 대상은 접수 신고가 없어 다시 처리할 수 없음
        act("REVIEW", reviewId, "HIDE", null, null)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("처리할 접수 신고가 없습니다."));
        mockMvc.perform(get("/api/reviews/" + reviewId)).andExpect(status().isOk());
    }

    @Test
    void 리뷰_숨기기는_작성자_삭제와_같이_곡_통계를_되돌린다() throws Exception {
        long trackId = nextTrackId();
        Session other = client.signUpAndLogin("rother");
        createReview(other.accessToken(), trackId, 4, "좋아요");
        long hiddenId = createReview(authorToken, trackId, 2, "신고될 리뷰");
        assertThat(songStats(trackId)).containsEntry("review_count", 2).containsEntry("average_rating", 3.0);

        report(reporterToken("rep"), "REVIEW", hiddenId, "ABUSE", null).andExpect(status().isCreated());
        act("REVIEW", hiddenId, "HIDE", null, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESOLVED"));

        assertThat(songStats(trackId)).containsEntry("review_count", 1).containsEntry("average_rating", 4.0);
        mockMvc.perform(get("/api/reviews/" + hiddenId)).andExpect(status().isNotFound());
        assertThat(jdbcTemplate.queryForObject(
                "SELECT action FROM reports WHERE target_type = 'REVIEW' AND target_id = ?", String.class, hiddenId))
                .isEqualTo("HIDE");
        // 숨긴 대상은 처리됨 목록에서 삭제됨으로 표시
        mockMvc.perform(withToken(get("/api/admin/reports?status=HANDLED"), adminToken))
                .andExpect(jsonPath("$.items[0].target.deleted").value(true))
                .andExpect(jsonPath("$.items[0].status").value("RESOLVED"));
    }

    @Test
    void 댓글_숨기기는_작성자_삭제와_같이_댓글_수와_알림을_정리한다() throws Exception {
        Session postOwner = client.signUpAndLogin("rowner");
        long postId = createPost(postOwner.accessToken());
        long commentId = id(mockMvc.perform(withToken(post("/api/board/" + postId + "/comments"), authorToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"comment\":\"신고될 댓글\"}")).andExpect(status().isCreated()));
        assertThat(commentCount(postId)).isEqualTo(1);
        assertThat(commentNotifications(commentId)).isEqualTo(1);

        report(reporterToken("rep"), "POST_COMMENT", commentId, "SPAM", null).andExpect(status().isCreated());
        act("POST_COMMENT", commentId, "HIDE", null, null).andExpect(status().isOk());

        assertThat(commentCount(postId)).isZero();
        assertThat(commentNotifications(commentId)).isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT deleted_at IS NOT NULL FROM post_comments WHERE id = ?", Boolean.class, commentId)).isTrue();
    }

    @Test
    void 신고가_없어도_관리자는_바로_숨기고_기록은_직접_숨김으로_남는다() throws Exception {
        long trackId = nextTrackId();
        long reviewId = createReview(authorToken, trackId, 3, "바로 숨길 리뷰");

        hideContent(authorToken, "REVIEW", reviewId, null).andExpect(status().isForbidden());
        assertThat(songStats(trackId)).containsEntry("review_count", 1);

        hideContent(adminToken, "REVIEW", reviewId, "  광고 글  ").andExpect(status().isNoContent());

        mockMvc.perform(get("/api/reviews/" + reviewId)).andExpect(status().isNotFound());
        assertThat(songStats(trackId)).containsEntry("review_count", 0);
        // 신고를 지어내지 않으므로 신고 통계는 그대로
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM reports", Integer.class)).isZero();
        assertThat(auditLogs()).singleElement().satisfies(log -> {
            assertThat(log).containsEntry("admin_id", adminId).containsEntry("action", "CONTENT_HIDE")
                    .containsEntry("target_type", "REVIEW").containsEntry("target_id", reviewId)
                    .containsEntry("subject_user_id", authorId).containsEntry("note", "광고 글");
            JsonNode details = objectMapper.readTree((String) log.get("details"));
            assertThat(details.get("preview").asText()).isEqualTo("바로 숨길 리뷰");
            assertThat(details.has("reportCount")).isFalse();
        });

        // 이미 사라진 대상과 없는 대상은 기록을 더 남기지 않음
        hideContent(adminToken, "REVIEW", reviewId, null)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("이미 삭제된 콘텐츠입니다."));
        hideContent(adminToken, "POST", Long.MAX_VALUE, null).andExpect(status().isConflict());
        assertThat(auditLogs()).hasSize(1);
    }

    @Test
    void 바로_숨길_때_접수된_신고가_있으면_함께_처리되고_댓글_수와_알림도_정리한다() throws Exception {
        Session postOwner = client.signUpAndLogin("rowner");
        long postId = createPost(postOwner.accessToken());
        long commentId = id(mockMvc.perform(withToken(post("/api/board/" + postId + "/comments"), authorToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"comment\":\"바로 숨길 댓글\"}")).andExpect(status().isCreated()));
        report(reporterToken("rep"), "POST_COMMENT", commentId, "SPAM", null).andExpect(status().isCreated());

        hideContent(adminToken, "POST_COMMENT", commentId, null).andExpect(status().isNoContent());

        assertThat(commentCount(postId)).isZero();
        assertThat(commentNotifications(commentId)).isZero();
        assertThat(receivedCount("POST_COMMENT", commentId)).isZero();
        mockMvc.perform(withToken(get("/api/admin/reports?status=HANDLED"), adminToken))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].status").value("RESOLVED"));
        assertThat(auditLogs()).singleElement().satisfies(log -> {
            assertThat(log).containsEntry("action", "REPORT_HIDE").containsEntry("target_id", commentId);
            assertThat(objectMapper.readTree((String) log.get("details")).get("reportCount").asInt()).isEqualTo(1);
        });

        // 글까지 숨기면 상세가 닫힘
        hideContent(adminToken, "POST", postId, null).andExpect(status().isNoContent());
        mockMvc.perform(get("/api/board/" + postId)).andExpect(status().isNotFound());
    }

    @Test
    void 이미_삭제된_대상은_삭제됨으로_보이고_기각만_할_수_있다() throws Exception {
        long postId = createPost(authorToken);
        report(reporterToken("rep"), "POST", postId, "SPAM", null).andExpect(status().isCreated());
        mockMvc.perform(withToken(delete("/api/board/" + postId), authorToken)).andExpect(status().isNoContent());

        mockMvc.perform(withToken(get("/api/admin/reports"), adminToken))
                .andExpect(jsonPath("$.items[0].targetId").value(postId))
                .andExpect(jsonPath("$.items[0].target.deleted").value(true))
                .andExpect(jsonPath("$.items[0].target.author.id").value(authorId));

        act("POST", postId, "HIDE", null, null)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("이미 삭제된 콘텐츠는 기각만 할 수 있습니다."));
        assertThat(receivedCount("POST", postId)).isEqualTo(1);

        act("POST", postId, "DISMISS", null, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.handledReports").value(1));
        assertThat(receivedCount("POST", postId)).isZero();
    }

    @Test
    void 처리와_함께_작성자를_정지하면_기존_토큰과_갱신과_로그인이_막히고_해제하면_다시_로그인한다() throws Exception {
        long postId = createPost(authorToken);
        report(reporterToken("rep"), "POST", postId, "ABUSE", null).andExpect(status().isCreated());

        act("POST", postId, "HIDE", "반복 욕설", Map.of("days", 7, "reason", "  욕설 반복  "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authorSuspendedUntil").isNotEmpty());

        assertThat(jdbcTemplate.queryForObject("SELECT suspension_reason FROM users WHERE id = ?", String.class,
                authorId)).isEqualTo("욕설 반복");
        // 정지할 때 리프레시 전체 폐기
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM refresh_tokens WHERE user_id = ? AND revoked_at IS NULL", Integer.class,
                authorId)).isZero();
        // 남은 액세스 토큰은 필터에서 인증되지 않음
        mockMvc.perform(withToken(get("/api/users/me"), authorToken)).andExpect(status().isUnauthorized());
        client.refresh(author.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        client.login(author.username(), PASSWORD, uniqueIp())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_SUSPENDED"))
                .andExpect(jsonPath("$.message").value(endsWith("까지 이용이 정지된 계정입니다.")));
        mockMvc.perform(withToken(get("/api/admin/reports"), adminToken))
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(withToken(get("/api/admin/reports?status=HANDLED"), adminToken))
                .andExpect(jsonPath("$.items[0].target.author.suspendedUntil").isNotEmpty());

        mockMvc.perform(withToken(delete("/api/admin/users/" + authorId + "/suspension"), adminToken))
                .andExpect(status().isNoContent());
        client.login(author.username(), PASSWORD, uniqueIp()).andExpect(status().isOk());
    }

    @Test
    void 무기한_정지는_무기한_문구로_안내하고_DB에서_직접_정지해도_갱신이_막힌다() throws Exception {
        mockMvc.perform(withToken(post("/api/admin/users/" + authorId + "/suspension"), adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"days\":null,\"reason\":\"스팸 계정\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.userId").value(authorId))
                .andExpect(jsonPath("$.reason").value("스팸 계정"));
        client.login(author.username(), PASSWORD, uniqueIp())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("이용이 무기한 정지된 계정입니다."));

        Session other = client.signUpAndLogin("rdirect");
        jdbcTemplate.update("UPDATE users SET suspended_until = '9999-12-31' WHERE username = ?", other.username());
        client.refresh(other.refreshToken(), ORIGIN, uniqueIp())
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_SUSPENDED"));
        // 정지로 막힌 갱신은 그 family를 폐기
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM refresh_tokens t JOIN users u ON u.id = t.user_id "
                        + "WHERE u.username = ? AND t.revoked_at IS NULL", Integer.class, other.username())).isZero();
    }

    @Test
    void 관리자는_자기_자신과_다른_관리자를_정지할_수_없고_실패하면_신고_처리도_되돌린다() throws Exception {
        User otherAdmin = newUser("radmin2");
        makeAdmin(otherAdmin.getId());

        suspend(adminId, 7).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("자기 자신은 정지할 수 없습니다."));
        suspend(otherAdmin.getId(), 7).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("관리자 계정은 정지할 수 없습니다."));
        suspend(authorId, 3).andExpect(status().isBadRequest());

        // 다른 관리자가 쓴 글을 숨기며 정지하려 하면 숨기기와 신고 처리까지 모두 롤백
        long postId = createPost(jwtUtil.createJwtToken(otherAdmin.getId()));
        report(reporterToken("rep"), "POST", postId, "ABUSE", null).andExpect(status().isCreated());
        act("POST", postId, "HIDE", null, Map.of("days", 30, "reason", "관리자 정지 시도"))
                .andExpect(status().isForbidden());
        assertThat(receivedCount("POST", postId)).isEqualTo(1);
        mockMvc.perform(get("/api/board/" + postId)).andExpect(status().isOk());
        assertThat(jdbcTemplate.queryForObject("SELECT suspended_until IS NULL FROM users WHERE id = ?",
                Boolean.class, otherAdmin.getId())).isTrue();
        // 조치가 롤백되면 같은 트랜잭션의 관리 기록도 없음
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM admin_audit_logs", Integer.class)).isZero();
    }

    @Test
    void 신고_처리와_정지와_해제는_관리_기록을_남기고_해제_기록에_이전_기한과_사유가_남는다() throws Exception {
        long reviewId = createReview(authorToken, nextTrackId(), 2, "기록될 리뷰 본문");
        report(reporterToken("arep1"), "REVIEW", reviewId, "ABUSE", null).andExpect(status().isCreated());
        report(reporterToken("arep2"), "REVIEW", reviewId, "SPAM", null).andExpect(status().isCreated());

        act("REVIEW", reviewId, "HIDE", "  욕설  ", Map.of("days", 7, "reason", "욕설 반복"))
                .andExpect(status().isOk());

        List<Map<String, Object>> logs = auditLogs();
        assertThat(logs).hasSize(2);
        Map<String, Object> hide = logs.get(0);
        assertThat(hide).containsEntry("admin_id", adminId).containsEntry("action", "REPORT_HIDE")
                .containsEntry("target_type", "REVIEW").containsEntry("target_id", reviewId)
                .containsEntry("subject_user_id", authorId).containsEntry("note", "욕설");
        JsonNode hideDetails = objectMapper.readTree((String) hide.get("details"));
        assertThat(hideDetails.get("reportCount").asInt()).isEqualTo(2);
        assertThat(hideDetails.get("reasons").get("ABUSE").asInt()).isEqualTo(1);
        assertThat(hideDetails.get("reasons").get("SPAM").asInt()).isEqualTo(1);
        assertThat(hideDetails.get("preview").asText()).isEqualTo("기록될 리뷰 본문");

        Map<String, Object> suspension = logs.get(1);
        assertThat(suspension).containsEntry("action", "USER_SUSPEND").containsEntry("target_type", "USER")
                .containsEntry("target_id", authorId).containsEntry("subject_user_id", authorId)
                .containsEntry("note", "욕설 반복");
        JsonNode suspendDetails = objectMapper.readTree((String) suspension.get("details"));
        assertThat(suspendDetails.get("days").asInt()).isEqualTo(7);
        assertThat(suspendDetails.get("viaReport").get("type").asText()).isEqualTo("REVIEW");
        assertThat(suspendDetails.get("viaReport").get("id").asLong()).isEqualTo(reviewId);
        String until = suspendDetails.get("until").asText();
        assertThat(until).isNotBlank();

        mockMvc.perform(withToken(delete("/api/admin/users/" + authorId + "/suspension"), adminToken))
                .andExpect(status().isNoContent());
        Map<String, Object> lift = auditLogs().get(2);
        assertThat(lift).containsEntry("action", "USER_SUSPENSION_LIFT").containsEntry("target_id", authorId);
        JsonNode liftDetails = objectMapper.readTree((String) lift.get("details"));
        assertThat(liftDetails.get("previousUntil").asText()).isEqualTo(until);
        assertThat(liftDetails.get("previousReason").asText()).isEqualTo("욕설 반복");

        // 정지 기록이 없는 회원의 해제는 바뀐 것이 없어 기록하지 않음
        mockMvc.perform(withToken(delete("/api/admin/users/" + authorId + "/suspension"), adminToken))
                .andExpect(status().isNoContent());
        assertThat(auditLogs()).hasSize(3);

        // 직접 정지는 신고 경로 없이, 무기한은 기간 없이 기록
        mockMvc.perform(withToken(post("/api/admin/users/" + authorId + "/suspension"), adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"days\":null,\"reason\":\"스팸 계정\"}"))
                .andExpect(status().isOk());
        JsonNode direct = objectMapper.readTree((String) auditLogs().get(3).get("details"));
        assertThat(direct.get("days").isNull()).isTrue();
        assertThat(direct.has("viaReport")).isFalse();
        assertThat(direct.get("until").asText()).startsWith("9999-12-31");
    }

    @Test
    void 신고_목록은_대상_수와_무관하게_쿼리_수가_일정하다() throws Exception {
        String reporter = reporterToken("rqc");
        createReportedTargets(reporter, 1);
        long fewer = countQueries(AdminReportQueue.RECEIVED);

        createReportedTargets(reporter, 4);
        long more = countQueries(AdminReportQueue.RECEIVED);

        assertThat(adminReportService.list(adminId, AdminReportQueue.RECEIVED, 0, 20).items()).hasSize(15);
        assertThat(more).isEqualTo(fewer);
    }

    @Test
    void 신고는_사용자별로_한_시간에_20회까지다() throws Exception {
        String reporter = reporterToken("rlimit");
        for (int i = 0; i < 20; i++) {
            report(reporter, "REVIEW", Long.MAX_VALUE - i, "SPAM", null).andExpect(status().isNotFound());
        }
        report(reporter, "REVIEW", Long.MAX_VALUE - 20, "SPAM", null)
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"));
    }

    // 리뷰·게시글·게시글 댓글을 하나씩 만들어 각각 신고
    private void createReportedTargets(String reporter, int rounds) throws Exception {
        for (int i = 0; i < rounds; i++) {
            long reviewId = createReview(authorToken, nextTrackId(), 3, "쿼리 수 리뷰");
            long postId = createPost(authorToken);
            long commentId = id(mockMvc.perform(withToken(post("/api/board/" + postId + "/comments"), authorToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"comment\":\"쿼리 수 댓글\"}")).andExpect(status().isCreated()));
            report(reporter, "REVIEW", reviewId, "SPAM", null).andExpect(status().isCreated());
            report(reporter, "POST", postId, "SPAM", null).andExpect(status().isCreated());
            report(reporter, "POST_COMMENT", commentId, "SPAM", null).andExpect(status().isCreated());
        }
    }

    private long countQueries(AdminReportQueue queue) {
        Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);
        statistics.clear();
        adminReportService.list(adminId, queue, 0, 20);
        return statistics.getPrepareStatementCount();
    }

    private ResultActions act(String targetType, long targetId, String action, String note,
            Map<String, Object> suspend) throws Exception {
        var body = objectMapper.createObjectNode();
        body.put("targetType", targetType);
        body.put("targetId", targetId);
        body.put("action", action);
        body.put("note", note);
        body.set("suspend", suspend == null ? null : objectMapper.valueToTree(suspend));
        return mockMvc.perform(withToken(post("/api/admin/reports/actions"), adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private ResultActions hideContent(String token, String targetType, long targetId, String note) throws Exception {
        var body = objectMapper.createObjectNode();
        body.put("targetType", targetType);
        body.put("targetId", targetId);
        body.put("note", note);
        return mockMvc.perform(withToken(post("/api/admin/content/hide"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private List<Map<String, Object>> auditLogs() {
        return jdbcTemplate.queryForList("SELECT admin_id, action, target_type, target_id, subject_user_id, note, "
                + "details::text AS details FROM admin_audit_logs ORDER BY id");
    }

    private ResultActions suspend(Long userId, int days) throws Exception {
        return mockMvc.perform(withToken(post("/api/admin/users/" + userId + "/suspension"), adminToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"days\":" + days + ",\"reason\":\"정지 테스트\"}"));
    }

    private ResultActions report(String token, String targetType, long targetId, String reason, String details)
            throws Exception {
        var body = objectMapper.createObjectNode();
        body.put("targetType", targetType);
        body.put("targetId", targetId);
        body.put("reason", reason);
        if (details != null) {
            body.put("details", details);
        }
        return mockMvc.perform(withToken(post("/api/reports"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)));
    }

    private long createReview(String token, long trackId, int rating, String comment) throws Exception {
        return id(mockMvc.perform(withToken(post("/api/reviews"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"itunesTrackId":%d,"title":"Test Song","artist":"Test Artist","rating":%d,"comment":"%s"}
                        """.formatted(trackId, rating, comment))).andExpect(status().isCreated()));
    }

    private long createPost(String token) throws Exception {
        return id(mockMvc.perform(withToken(post("/api/board"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"관리 테스트 글\",\"content\":\"본문\"}")).andExpect(status().isCreated()));
    }

    private String reporterToken(String prefix) {
        return jwtUtil.createJwtToken(newUser(prefix).getId());
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    // 운영의 관리자 지정 절차와 같은 SQL
    private void makeAdmin(Long userId) {
        jdbcTemplate.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", userId);
    }

    private Map<String, Object> songStats(long trackId) {
        return jdbcTemplate.queryForMap(
                "SELECT review_count, average_rating FROM songs WHERE itunes_track_id = ?", trackId);
    }

    private int commentCount(long postId) {
        return jdbcTemplate.queryForObject("SELECT comment_count FROM posts WHERE id = ?", Integer.class, postId);
    }

    private int commentNotifications(long commentId) {
        return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM notifications WHERE comment_id = ?", Integer.class,
                commentId);
    }

    private int receivedCount(String targetType, long targetId) {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM reports WHERE target_type = ? AND target_id = ? AND status = 'RECEIVED'",
                Integer.class, targetType, targetId);
    }

    private long userIdOf(String username) {
        return jdbcTemplate.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
    }

    private long nextTrackId() {
        return SEQUENCE.incrementAndGet();
    }

    private long id(ResultActions result) throws Exception {
        JsonNode node = objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
        return node.get("id").asLong();
    }

    private MockHttpServletRequestBuilder withToken(MockHttpServletRequestBuilder request, String token) {
        return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }
}
