package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class ActivityRecordingIntegrationTests {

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

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User author;
    private String token;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        author = userRepository.save(new User("activity-author-" + SEQUENCE.incrementAndGet(), "encoded"));
        token = jwtUtil.createJwtToken(author.getId());
    }

    @Test
    void 리뷰를_쓰면_같은_시각으로_활동이_기록된다() throws Exception {
        long reviewId = idOf(createReview(SEQUENCE.incrementAndGet()).andExpect(status().isCreated()));

        Map<String, Object> activity = jdbcTemplate.queryForMap("""
                SELECT a.type, a.actor_id, a.review_id, a.post_id, a.created_at = r.created_at AS same_time
                FROM activities a JOIN reviews r ON r.id = a.review_id WHERE a.review_id = ?
                """, reviewId);
        assertThat(activity).containsEntry("type", "REVIEW")
                .containsEntry("actor_id", author.getId())
                .containsEntry("same_time", true);
        assertThat(activity.get("post_id")).isNull();
    }

    @Test
    void 글을_쓰면_곡_첨부와_상관없이_활동이_기록된다() throws Exception {
        long plainId = idOf(createPost("곡 없는 글", null));
        long songId = idOf(createPost("곡 붙인 글", SEQUENCE.incrementAndGet()));

        List<Long> postIds = jdbcTemplate.queryForList(
                "SELECT post_id FROM activities WHERE actor_id = ? AND type = 'POST' ORDER BY id",
                Long.class, author.getId());
        assertThat(postIds).containsExactly(plainId, songId);
    }

    @Test
    void 중복_리뷰가_거절되면_활동이_더_생기지_않는다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        createReview(trackId).andExpect(status().isCreated());

        createReview(trackId).andExpect(status().isConflict());

        assertThat(activityCount()).isEqualTo(1);
    }

    @Test
    void 리뷰를_지우고_같은_곡에_다시_쓰면_새_활동이_생긴다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long first = idOf(createReview(trackId).andExpect(status().isCreated()));
        mockMvc.perform(withToken(delete("/api/reviews/" + first))).andExpect(status().isNoContent());

        long second = idOf(createReview(trackId).andExpect(status().isCreated()));

        List<Long> reviewIds = jdbcTemplate.queryForList(
                "SELECT review_id FROM activities WHERE actor_id = ? ORDER BY id", Long.class, author.getId());
        assertThat(reviewIds).containsExactly(first, second);
    }

    @Test
    void 활동_저장이_실패하면_리뷰와_글도_함께_취소된다() throws Exception {
        jdbcTemplate.execute("""
                CREATE OR REPLACE FUNCTION fail_activity_insert() RETURNS trigger AS $$
                BEGIN RAISE EXCEPTION 'activity insert blocked'; END;
                $$ LANGUAGE plpgsql
                """);
        jdbcTemplate.execute("""
                CREATE TRIGGER trg_fail_activity_insert BEFORE INSERT ON activities
                FOR EACH ROW EXECUTE FUNCTION fail_activity_insert()
                """);
        try {
            createReview(SEQUENCE.incrementAndGet()).andExpect(status().isInternalServerError());
            createPost("취소될 글", null).andExpect(status().isInternalServerError());
        } finally {
            jdbcTemplate.execute("DROP TRIGGER trg_fail_activity_insert ON activities");
            jdbcTemplate.execute("DROP FUNCTION fail_activity_insert()");
        }

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM reviews WHERE user_id = ?", Integer.class,
                author.getId())).isZero();
        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM posts WHERE user_id = ?", Integer.class,
                author.getId())).isZero();
        assertThat(activityCount()).isZero();
    }

    private int activityCount() {
        return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM activities WHERE actor_id = ?", Integer.class,
                author.getId());
    }

    private ResultActions createReview(long trackId) throws Exception {
        return mockMvc.perform(withToken(post("/api/reviews")).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"itunesTrackId":%d,"rating":4,"comment":"감상"}
                        """.formatted(trackId)));
    }

    private ResultActions createPost(String title, Long trackId) throws Exception {
        String song = trackId == null ? "" : ",\"itunesTrackId\":" + trackId;
        return mockMvc.perform(withToken(post("/api/board")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"%s\",\"content\":\"내용\"%s}"
                        .formatted(title, song)));
    }

    private MockHttpServletRequestBuilder withToken(MockHttpServletRequestBuilder request) {
        return request.header("Authorization", "Bearer " + token);
    }

    private long idOf(ResultActions result) throws Exception {
        return idOf(result.andReturn().getResponse().getContentAsString());
    }

    private long idOf(String json) {
        try {
            return objectMapper.readTree(json).get("id").asLong();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
