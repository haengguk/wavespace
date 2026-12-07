package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.ReportTargetType;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ReportRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class ReportApiIntegrationTests {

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
    private ReportRepository reportRepository;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User author;
    private User reporter;
    private String authorToken;
    private String reporterToken;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        author = userRepository.save(new User("report-author-" + SEQUENCE.incrementAndGet(), "encoded"));
        reporter = userRepository.save(new User("report-user-" + SEQUENCE.incrementAndGet(), "encoded"));
        authorToken = jwtUtil.createJwtToken(author.getId());
        reporterToken = jwtUtil.createJwtToken(reporter.getId());
    }

    // 다른 테스트가 사용자 테이블을 비울 수 있도록 신고 행을 남기지 않는다.
    @AfterEach
    void tearDown() {
        reportRepository.deleteAll(reportRepository.findAll().stream()
                .filter(report -> report.getReporterId().equals(reporter.getId()))
                .toList());
    }

    @Test
    void 로그인하지_않으면_신고할_수_없다() throws Exception {
        mockMvc.perform(post("/api/reports")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body("REVIEW", 1, "SPAM", null)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 리뷰_게시글_댓글을_신고하면_접수_상태로_저장된다() throws Exception {
        long reviewId = createReview();
        long postId = createPost();
        long commentId = createComment(postId);

        report("REVIEW", reviewId, "COPYRIGHT", "가사 전문이 올라와 있습니다.")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.targetType").value("REVIEW"))
                .andExpect(jsonPath("$.targetId").value(reviewId))
                .andExpect(jsonPath("$.reason").value("COPYRIGHT"))
                .andExpect(jsonPath("$.status").value("RECEIVED"));
        report("POST", postId, "ABUSE", null).andExpect(status().isCreated());
        report("POST_COMMENT", commentId, "OTHER", "  ").andExpect(status().isCreated());

        assertThat(reportRepository.existsByReporterIdAndTargetTypeAndTargetId(
                reporter.getId(), ReportTargetType.POST_COMMENT, commentId)).isTrue();
    }

    @Test
    void 같은_콘텐츠를_다시_신고하면_409이다() throws Exception {
        long postId = createPost();

        report("POST", postId, "SPAM", null).andExpect(status().isCreated());
        report("POST", postId, "ABUSE", null)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("이미 신고한 콘텐츠입니다."));
    }

    @Test
    void 내가_쓴_콘텐츠는_신고할_수_없다() throws Exception {
        long postId = createPost();

        mockMvc.perform(authorized(post("/api/reports"), authorToken, body("POST", postId, "SPAM", null)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 없거나_삭제된_콘텐츠는_404이다() throws Exception {
        long postId = createPost();
        mockMvc.perform(authorized(delete("/api/board/" + postId), authorToken, null))
                .andExpect(status().isNoContent());

        report("POST", postId, "SPAM", null).andExpect(status().isNotFound());
        report("REVIEW", Long.MAX_VALUE, "SPAM", null).andExpect(status().isNotFound());
    }

    @Test
    void 사유가_없거나_알_수_없거나_상세가_너무_길면_400이다() throws Exception {
        long postId = createPost();

        mockMvc.perform(authorized(post("/api/reports"), reporterToken,
                        "{\"targetType\":\"POST\",\"targetId\":" + postId + "}"))
                .andExpect(status().isBadRequest());
        report("POST", postId, "UNKNOWN", null).andExpect(status().isBadRequest());
        report("POST", postId, "OTHER", "가".repeat(1001)).andExpect(status().isBadRequest());
        assertThat(reportRepository.findAll().stream().filter(r -> r.getTargetId().equals(postId))).isEmpty();
    }

    private ResultActions report(String targetType, long targetId, String reason, String details) throws Exception {
        return mockMvc.perform(authorized(post("/api/reports"), reporterToken, body(targetType, targetId, reason, details)));
    }

    private String body(String targetType, long targetId, String reason, String details) throws Exception {
        var node = objectMapper.createObjectNode();
        node.put("targetType", targetType);
        node.put("targetId", targetId);
        node.put("reason", reason);
        if (details != null) {
            node.put("details", details);
        }
        return objectMapper.writeValueAsString(node);
    }

    private long createReview() throws Exception {
        return id(mockMvc.perform(authorized(post("/api/reviews"), authorToken, """
                {"itunesTrackId":%d,"title":"Test Song","artist":"Test Artist","rating":3,"comment":"감상"}
                """.formatted(SEQUENCE.incrementAndGet()))).andExpect(status().isCreated()));
    }

    private long createPost() throws Exception {
        return id(mockMvc.perform(authorized(post("/api/board"), authorToken, """
                {"title":"신고 테스트 글","content":"본문"}
                """)).andExpect(status().isCreated()));
    }

    private long createComment(long postId) throws Exception {
        return id(mockMvc.perform(authorized(post("/api/board/" + postId + "/comments"), authorToken, """
                {"comment":"신고 테스트 댓글"}
                """)).andExpect(status().isCreated()));
    }

    private long id(ResultActions result) throws Exception {
        JsonNode node = objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
        return node.get("id").asLong();
    }

    private MockHttpServletRequestBuilder authorized(MockHttpServletRequestBuilder request, String token, String body) {
        request.header("Authorization", "Bearer " + token);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return request;
    }
}
