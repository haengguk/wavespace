package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ReportRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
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
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class ReviewDetailApiIntegrationTests {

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
    private ReviewRepository reviewRepository;
    @Autowired
    private ReportRepository reportRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User author;
    private User fan;
    private User other;

    @BeforeEach
    void setUp() {
        clearData();
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        ItunesLookupStub.stubAnyAlbum(musicSearchService);
        author = newUser("rd-author");
        fan = newUser("rd-fan");
        other = newUser("rd-other");
    }

    // 다른 테스트의 리뷰·사용자 일괄 삭제가 FK에 막히지 않도록 댓글·알림·신고 정리
    @AfterEach
    void tearDown() {
        clearData();
        reportRepository.deleteAll(reportRepository.findAll().stream()
                .filter(report -> report.getReporterId().equals(fan.getId()))
                .toList());
    }

    @Test
    void 곡_리뷰_상세는_작성자와_대상_요약과_카운터를_담아_비로그인에게도_열린다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long reviewId = createSongReview(author, trackId, "긴 감상");
        authorized(post("/api/reviews/" + reviewId + "/like"), fan, null).andExpect(status().isOk());
        createComment(reviewId, fan, "첫 댓글");
        createComment(reviewId, other, "둘째 댓글");

        mockMvc.perform(get("/api/reviews/" + reviewId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(reviewId))
                .andExpect(jsonPath("$.rating").value(4.5))
                .andExpect(jsonPath("$.comment").value("긴 감상"))
                .andExpect(jsonPath("$.createdAt").exists())
                .andExpect(jsonPath("$.updatedAt").doesNotExist())
                .andExpect(jsonPath("$.likeCount").value(1))
                .andExpect(jsonPath("$.commentCount").value(2))
                .andExpect(jsonPath("$.liked").value(false))
                .andExpect(jsonPath("$.author.id").value(author.getId()))
                .andExpect(jsonPath("$.author.username").value(author.getUsername()))
                .andExpect(jsonPath("$.target.type").value("SONG"))
                .andExpect(jsonPath("$.target.itunesId").value(trackId))
                .andExpect(jsonPath("$.target.songId").isNumber())
                .andExpect(jsonPath("$.target.title").value("Test Song " + trackId))
                .andExpect(jsonPath("$.target.artist").value("Test Artist"))
                .andExpect(jsonPath("$.target.releaseYear").value(2020))
                .andExpect(jsonPath("$.target.averageRating").value(4.5))
                .andExpect(jsonPath("$.target.reviewCount").value(1));

        authorized(get("/api/reviews/" + reviewId), fan, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liked").value(true));
        authorized(get("/api/reviews/" + reviewId), other, null)
                .andExpect(jsonPath("$.liked").value(false));
    }

    @Test
    void 앨범_리뷰_상세는_컬렉션_ID를_내리고_곡_ID는_없다() throws Exception {
        long collectionId = SEQUENCE.incrementAndGet();
        long reviewId = idOf(authorized(post("/api/albums/" + collectionId + "/reviews"), author,
                "{\"rating\":3.5,\"comment\":\"앨범 감상\"}").andExpect(status().isCreated()));

        mockMvc.perform(get("/api/reviews/" + reviewId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.target.type").value("ALBUM"))
                .andExpect(jsonPath("$.target.itunesId").value(collectionId))
                .andExpect(jsonPath("$.target.songId").doesNotExist())
                .andExpect(jsonPath("$.target.title").value("Test Album " + collectionId))
                .andExpect(jsonPath("$.target.reviewCount").value(1));
    }

    @Test
    void 수정_시각은_별점이나_본문이_실제로_바뀐_뒤에만_내려간다() throws Exception {
        long reviewId = createSongReview(author, SEQUENCE.incrementAndGet(), "처음");

        authorized(put("/api/reviews/" + reviewId), author, "{\"rating\":4.5,\"comment\":\"처음\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.updatedAt").doesNotExist());
        mockMvc.perform(get("/api/reviews/" + reviewId)).andExpect(jsonPath("$.updatedAt").doesNotExist());

        authorized(put("/api/reviews/" + reviewId), author, "{\"rating\":4.5,\"comment\":\"고침\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.updatedAt").exists());
        mockMvc.perform(get("/api/reviews/" + reviewId))
                .andExpect(jsonPath("$.comment").value("고침"))
                .andExpect(jsonPath("$.updatedAt").exists());
    }

    @Test
    void 삭제되거나_없는_리뷰의_상세와_댓글은_404이다() throws Exception {
        long reviewId = createSongReview(author, SEQUENCE.incrementAndGet(), "감상");
        long commentId = createComment(reviewId, fan, "댓글");
        authorized(delete("/api/reviews/" + reviewId), author, null).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/reviews/" + reviewId)).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/reviews/" + reviewId + "/comments")).andExpect(status().isNotFound());
        authorized(post("/api/reviews/" + reviewId + "/comments"), fan, "{\"comment\":\"새 댓글\"}")
                .andExpect(status().isNotFound());
        authorized(put("/api/reviews/" + reviewId + "/comments/" + commentId), fan, "{\"comment\":\"고침\"}")
                .andExpect(status().isNotFound());
        authorized(delete("/api/reviews/" + reviewId + "/comments/" + commentId), fan, null)
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/reviews/-1")).andExpect(status().isNotFound());
    }

    @Test
    void 리뷰_본문은_3000자까지만_받고_세_요청_모두_같게_검증한다() throws Exception {
        String max = "가".repeat(3000);
        String over = "가".repeat(3001);
        long collectionId = SEQUENCE.incrementAndGet();
        long trackId = SEQUENCE.incrementAndGet();

        authorized(post("/api/reviews"), author, "{\"itunesTrackId\":%d,\"rating\":4,\"comment\":\"%s\"}"
                .formatted(SEQUENCE.incrementAndGet(), over))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("리뷰는 3000자 이내로 입력해주세요."));
        authorized(post("/api/albums/" + collectionId + "/reviews"), author,
                "{\"rating\":4,\"comment\":\"%s\"}".formatted(over))
                .andExpect(status().isBadRequest());

        long songReviewId = idOf(authorized(post("/api/reviews"), author,
                "{\"itunesTrackId\":%d,\"rating\":4,\"comment\":\"%s\"}".formatted(trackId, max))
                .andExpect(status().isCreated()));
        authorized(post("/api/albums/" + collectionId + "/reviews"), author,
                "{\"rating\":4,\"comment\":\"%s\"}".formatted(max)).andExpect(status().isCreated());
        authorized(put("/api/reviews/" + songReviewId), author,
                "{\"rating\":4,\"comment\":\"%s\"}".formatted(over)).andExpect(status().isBadRequest());
        authorized(put("/api/reviews/" + songReviewId), author,
                "{\"rating\":3,\"comment\":\"%s\"}".formatted(max)).andExpect(status().isOk());

        mockMvc.perform(get("/api/reviews/" + songReviewId))
                .andExpect(jsonPath("$.comment").value(max));
        // 검증에 걸린 요청은 저장되지 않아 곡 리뷰는 하나뿐
        assertThat(reviewRepository.countByUserIdAndDeletedAtIsNull(author.getId())).isEqualTo(2);
    }

    @Test
    void 리뷰_제목은_40자까지만_받고_네_요청_모두_같게_검증한다() throws Exception {
        String max = "가".repeat(40);
        String body = "{\"rating\":4,\"headline\":\"%s\"}";
        String over = body.formatted("가".repeat(41));
        String message = "제목은 40자 이내로 입력해주세요.";

        authorized(post("/api/reviews"), author, "{\"itunesTrackId\":%d,\"rating\":4,\"headline\":\"%s\"}"
                .formatted(SEQUENCE.incrementAndGet(), "가".repeat(41)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(message));
        authorized(post("/api/albums/" + SEQUENCE.incrementAndGet() + "/reviews"), author, over)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(message));
        authorized(post("/api/artists/{name}/reviews", "가수").param("artistId", "1"), author, over)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(message));

        long songReviewId = idOf(authorized(post("/api/reviews"), author,
                "{\"itunesTrackId\":%d,\"rating\":4,\"headline\":\"%s\"}".formatted(SEQUENCE.incrementAndGet(), max))
                .andExpect(status().isCreated()));
        authorized(put("/api/reviews/" + songReviewId), author, over)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(message));

        mockMvc.perform(get("/api/reviews/" + songReviewId))
                .andExpect(jsonPath("$.headline").value(max));
    }

    @Test
    void 리뷰_목록_응답에_댓글_수와_수정_시각이_들어_있다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long reviewId = createSongReview(author, trackId, "감상");
        createComment(reviewId, fan, "댓글");

        mockMvc.perform(get("/api/reviews").param("songId", String.valueOf(songIdOf(reviewId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(reviewId))
                .andExpect(jsonPath("$.content[0].commentCount").value(1))
                .andExpect(jsonPath("$.content[0].updatedAt").doesNotExist());
    }

    @Test
    void 댓글은_오래된_순으로_조회하고_작성자만_고치고_지울_수_있다() throws Exception {
        long reviewId = createSongReview(author, SEQUENCE.incrementAndGet(), "감상");
        long first = createComment(reviewId, fan, "첫째");
        long second = createComment(reviewId, other, "둘째");

        mockMvc.perform(get("/api/reviews/" + reviewId + "/comments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].id").value(first))
                .andExpect(jsonPath("$.content[0].content").value("첫째"))
                .andExpect(jsonPath("$.content[0].userId").value(fan.getId()))
                .andExpect(jsonPath("$.content[0].username").value(fan.getUsername()))
                .andExpect(jsonPath("$.content[1].id").value(second));
        mockMvc.perform(get("/api/reviews/" + reviewId + "/comments").param("size", "1").param("page", "1"))
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].id").value(second));

        authorized(put("/api/reviews/" + reviewId + "/comments/" + first), other, "{\"comment\":\"가로채기\"}")
                .andExpect(status().isForbidden());
        authorized(delete("/api/reviews/" + reviewId + "/comments/" + first), other, null)
                .andExpect(status().isForbidden());
        authorized(put("/api/reviews/" + reviewId + "/comments/" + first), fan, "{\"comment\":\" 고침 \"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("고침"));
        authorized(delete("/api/reviews/" + reviewId + "/comments/" + first), fan, null)
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/reviews/" + reviewId))
                .andExpect(jsonPath("$.commentCount").value(1));
        mockMvc.perform(get("/api/reviews/" + reviewId + "/comments"))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(second));
    }

    @Test
    void 댓글은_비어_있거나_500자를_넘으면_400이고_로그인이_필요하다() throws Exception {
        long reviewId = createSongReview(author, SEQUENCE.incrementAndGet(), "감상");
        String path = "/api/reviews/" + reviewId + "/comments";

        authorized(post(path), fan, "{\"comment\":\"   \"}").andExpect(status().isBadRequest());
        authorized(post(path), fan, "{\"comment\":\"%s\"}".formatted("가".repeat(501)))
                .andExpect(status().isBadRequest());
        authorized(post(path), fan, "{\"comment\":\"%s\"}".formatted("가".repeat(500)))
                .andExpect(status().isCreated());
        mockMvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content("{\"comment\":\"익명\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 알림_목록은_리뷰_좋아요와_리뷰_댓글_모두_리뷰_ID와_대상_요약을_내린다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long reviewId = createSongReview(author, trackId, "감상");
        authorized(post("/api/reviews/" + reviewId + "/like"), other, null).andExpect(status().isOk());
        String longComment = "가".repeat(120);
        long commentId = createComment(reviewId, fan, longComment);

        authorized(get("/api/notifications"), author, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].type").value("REVIEW_COMMENT"))
                .andExpect(jsonPath("$.items[0].actor.id").value(fan.getId()))
                .andExpect(jsonPath("$.items[0].target.id").value(reviewId))
                .andExpect(jsonPath("$.items[0].target.title").value("Test Song " + trackId))
                .andExpect(jsonPath("$.items[0].target.targetType").value("SONG"))
                .andExpect(jsonPath("$.items[0].target.itunesId").value(trackId))
                .andExpect(jsonPath("$.items[0].comment.id").value(commentId))
                .andExpect(jsonPath("$.items[0].comment.preview").value("가".repeat(80)))
                .andExpect(jsonPath("$.items[1].type").value("REVIEW_LIKE"))
                .andExpect(jsonPath("$.items[1].target.id").value(reviewId))
                .andExpect(jsonPath("$.items[1].comment").doesNotExist());

        authorized(delete("/api/reviews/" + reviewId + "/comments/" + commentId), fan, null)
                .andExpect(status().isNoContent());
        authorized(get("/api/notifications"), author, null)
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].type").value("REVIEW_LIKE"));
    }

    @Test
    void 리뷰_댓글을_신고할_수_있고_내_댓글이나_삭제된_댓글은_신고할_수_없다() throws Exception {
        long reviewId = createSongReview(author, SEQUENCE.incrementAndGet(), "감상");
        long commentId = createComment(reviewId, other, "신고 대상");
        long fanComment = createComment(reviewId, fan, "내 댓글");

        authorized(post("/api/reports"), fan, report(commentId))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.targetType").value("REVIEW_COMMENT"))
                .andExpect(jsonPath("$.targetId").value(commentId));
        authorized(post("/api/reports"), fan, report(commentId)).andExpect(status().isConflict());
        authorized(post("/api/reports"), fan, report(fanComment)).andExpect(status().isBadRequest());

        long deletedComment = createComment(reviewId, other, "곧 삭제");
        authorized(delete("/api/reviews/" + reviewId + "/comments/" + deletedComment), other, null)
                .andExpect(status().isNoContent());
        authorized(post("/api/reports"), fan, report(deletedComment)).andExpect(status().isNotFound());

        // 리뷰가 삭제되면 그 댓글도 볼 수 없으므로 신고 대상이 아님
        long lastComment = createComment(reviewId, other, "리뷰와 함께 사라짐");
        authorized(delete("/api/reviews/" + reviewId), author, null).andExpect(status().isNoContent());
        authorized(post("/api/reports"), fan, report(lastComment)).andExpect(status().isNotFound());
    }

    private String report(long commentId) {
        return "{\"targetType\":\"REVIEW_COMMENT\",\"targetId\":%d,\"reason\":\"SPAM\"}".formatted(commentId);
    }

    private long createSongReview(User user, long trackId, String comment) throws Exception {
        return idOf(authorized(post("/api/reviews"), user,
                "{\"itunesTrackId\":%d,\"rating\":4.5,\"comment\":\"%s\"}".formatted(trackId, comment))
                .andExpect(status().isCreated()));
    }

    private long createComment(long reviewId, User user, String text) throws Exception {
        return idOf(authorized(post("/api/reviews/" + reviewId + "/comments"), user,
                "{\"comment\":\"%s\"}".formatted(text)).andExpect(status().isCreated()));
    }

    private long songIdOf(long reviewId) {
        return jdbcTemplate.queryForObject("select song_id from reviews where id = ?", Long.class, reviewId);
    }

    private long idOf(ResultActions result) throws Exception {
        JsonNode body = objectMapper.readTree(
                result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
        return body.get("id").asLong();
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request, User user, String body) throws Exception {
        request.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(user.getId()));
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }

    private void clearData() {
        jdbcTemplate.update("delete from notifications");
        jdbcTemplate.update("delete from review_comments");
    }
}
