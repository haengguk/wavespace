package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.FeedService;
import io.github.haengguk.wavespace.services.FollowService;
import io.github.haengguk.wavespace.services.MusicSearchService;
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
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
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
class FeedApiIntegrationTests {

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
    private FollowService followService;
    @Autowired
    private FeedService feedService;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private EntityManagerFactory entityManagerFactory;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User viewer;
    private User alice;
    private User bob;
    private User stranger;
    private String viewerToken;
    private String aliceToken;
    private String bobToken;
    private String strangerToken;
    private Statistics statistics;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        viewer = newUser("feed-viewer");
        alice = newUser("feed-alice");
        bob = newUser("feed-bob");
        stranger = newUser("feed-stranger");
        viewerToken = jwtUtil.createJwtToken(viewer.getId());
        aliceToken = jwtUtil.createJwtToken(alice.getId());
        bobToken = jwtUtil.createJwtToken(bob.getId());
        strangerToken = jwtUtil.createJwtToken(stranger.getId());
        followService.follow(viewer.getId(), alice.getId());
        followService.follow(viewer.getId(), bob.getId());

        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
    }

    @AfterEach
    void tearDown() {
        statistics.setStatisticsEnabled(false);
    }

    @Test
    void 팔로우한_사람의_평가만_최신순으로_보이고_글은_빠진다() throws Exception {
        long aliceReview = createReview(aliceToken);
        createSongPost(bobToken, "밥의 추천");
        createReview(strangerToken);
        createPlainPost(aliceToken, "앨리스의 글");
        long bobReview = createReview(bobToken);

        authorized(get("/api/feed"), viewerToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.nextCursor").doesNotExist())
                .andExpect(jsonPath("$.items[0].type").value("REVIEW"))
                .andExpect(jsonPath("$.items[0].actor.id").value(bob.getId()))
                .andExpect(jsonPath("$.items[0].actor.username").value(bob.getUsername()))
                .andExpect(jsonPath("$.items[0].review.id").value(bobReview))
                .andExpect(jsonPath("$.items[0].post").doesNotExist())
                .andExpect(jsonPath("$.items[1].type").value("REVIEW"))
                .andExpect(jsonPath("$.items[1].actor.id").value(alice.getId()))
                .andExpect(jsonPath("$.items[1].review.id").value(aliceReview))
                .andExpect(jsonPath("$.items[1].review.rating").value(4.0))
                .andExpect(jsonPath("$.items[1].review.liked").value(false))
                .andExpect(jsonPath("$.items[1].review.song.title").exists());
    }

    @Test
    void 팔로우한_사람이_없으면_빈_피드이다() throws Exception {
        createReview(aliceToken);

        authorized(get("/api/feed"), strangerToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)))
                .andExpect(jsonPath("$.nextCursor").doesNotExist());
    }

    @Test
    void 비로그인은_피드를_볼_수_없다() throws Exception {
        mockMvc.perform(get("/api/feed")).andExpect(status().isUnauthorized());
    }

    @Test
    void 전체_피드는_팔로우와_무관하게_모든_사람의_평가를_최신순으로_보여준다() throws Exception {
        long strangerReview = createReview(strangerToken);
        createSongPost(aliceToken, "앨리스 추천");
        long viewerReview = createReview(viewerToken);

        // 다른 테스트가 남긴 활동이 더 오래된 쪽에 있을 수 있어 첫 페이지 크기를 만든 평가 수로 제한
        authorized(get("/api/feed/all").param("size", "2"), strangerToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].type").value("REVIEW"))
                .andExpect(jsonPath("$.items[0].actor.id").value(viewer.getId()))
                .andExpect(jsonPath("$.items[0].review.id").value(viewerReview))
                .andExpect(jsonPath("$.items[1].actor.id").value(stranger.getId()))
                .andExpect(jsonPath("$.items[1].review.id").value(strangerReview));
    }

    @Test
    void 전체_피드도_커서로_이어_읽으면_빠지거나_겹치는_항목이_없다() throws Exception {
        List<Long> expectedIds = new ArrayList<>();
        List<Long> postIds = new ArrayList<>();
        for (int index = 0; index < 4; index++) {
            expectedIds.add(0, createReview(strangerToken));
            postIds.add(createSongPost(aliceToken, "전체 추천 " + index));
            expectedIds.add(0, createReview(aliceToken));
        }
        long deleted = createReview(strangerToken);
        authorized(delete("/api/reviews/" + deleted), strangerToken).andExpect(status().isNoContent());

        List<Long> collected = new ArrayList<>();
        Long cursor = null;
        while (collected.size() < expectedIds.size()) {
            JsonNode page = readFeed("/api/feed/all", viewerToken, cursor, 3);
            collected.addAll(idsOf(page));
            assertThat(page.get("nextCursor").isNull()).isFalse();
            cursor = page.get("nextCursor").asLong();
        }

        assertThat(collected.subList(0, expectedIds.size())).containsExactlyElementsOf(expectedIds);
        assertThat(collected).doesNotHaveDuplicates().doesNotContain(deleted);
        assertThat(postIds).isNotEmpty();
    }

    @Test
    void 비로그인은_전체_피드를_볼_수_없다() throws Exception {
        mockMvc.perform(get("/api/feed/all")).andExpect(status().isUnauthorized());
    }

    @Test
    void 커서로_이어_읽으면_빠지거나_겹치는_항목이_없다() throws Exception {
        List<Long> expectedIds = new ArrayList<>();
        for (int index = 0; index < 4; index++) {
            expectedIds.add(0, createReview(aliceToken));
            createSongPost(bobToken, "추천 " + index);
            expectedIds.add(0, createReview(bobToken));
        }

        List<Long> reviewIds = new ArrayList<>();
        Long cursor = null;
        int pages = 0;
        do {
            JsonNode page = readFeed(viewerToken, cursor, 3);
            reviewIds.addAll(idsOf(page));
            cursor = page.get("nextCursor").isNull() ? null : page.get("nextCursor").asLong();
            pages++;
            assertThat(pages).isLessThanOrEqualTo(5);
        } while (cursor != null);

        assertThat(pages).isEqualTo(3);
        assertThat(reviewIds).hasSize(8).doesNotHaveDuplicates();
        assertThat(reviewIds).containsExactlyElementsOf(expectedIds);
    }

    @Test
    void 삭제된_평가와_글이_앞에_많아도_페이지는_요청_크기만큼_채워진다() throws Exception {
        long keptOne = createReview(aliceToken);
        createSongPost(bobToken, "남는 추천");
        long keptTwo = createReview(bobToken);
        long keptThree = createReview(aliceToken);
        for (int index = 0; index < 6; index++) {
            long deleted = createReview(index % 2 == 0 ? aliceToken : bobToken);
            authorized(delete("/api/reviews/" + deleted), index % 2 == 0 ? aliceToken : bobToken)
                    .andExpect(status().isNoContent());
        }
        createPlainPost(aliceToken, "뒤에 쓴 글");

        JsonNode page = readFeed(viewerToken, null, 3);

        assertThat(page.get("items")).hasSize(3);
        assertThat(page.get("nextCursor").isNull()).isTrue();
        assertThat(idsOf(page)).containsExactly(keptThree, keptTwo, keptOne);
    }

    @Test
    void 탈퇴한_사용자의_활동은_피드와_프로필에서_빠진다() throws Exception {
        createReview(aliceToken);
        long bobReview = createReview(bobToken);
        transactionTemplate.executeWithoutResult(status ->
                userRepository.findById(alice.getId()).orElseThrow().withdraw("unusable"));

        JsonNode page = readFeed(viewerToken, null, 20);

        assertThat(idsOf(page)).containsExactly(bobReview);
        mockMvc.perform(get("/api/users/" + alice.getId() + "/activities")).andExpect(status().isNotFound());
    }

    @Test
    void 내가_좋아요한_평가는_liked로_표시된다() throws Exception {
        long review = createReview(aliceToken);
        createReview(bobToken);
        authorized(post("/api/reviews/" + review + "/like"), viewerToken).andExpect(status().isOk());

        authorized(get("/api/feed"), viewerToken)
                .andExpect(jsonPath("$.items[0].review.liked").value(false))
                .andExpect(jsonPath("$.items[1].review.liked").value(true))
                .andExpect(jsonPath("$.items[1].review.likeCount").value(1));
    }

    @Test
    void 프로필_최근_활동은_비로그인도_보고_그_사람의_평가만_나온다() throws Exception {
        long aliceReview = createReview(aliceToken);
        createSongPost(aliceToken, "앨리스 추천");
        createPlainPost(aliceToken, "앨리스 글");
        createReview(bobToken);

        mockMvc.perform(get("/api/users/" + alice.getId() + "/activities"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].review.id").value(aliceReview))
                .andExpect(jsonPath("$.items[0].review.liked").value(false));
        authorized(post("/api/reviews/" + aliceReview + "/like"), viewerToken).andExpect(status().isOk());
        authorized(get("/api/users/" + alice.getId() + "/activities"), viewerToken)
                .andExpect(jsonPath("$.items[0].review.liked").value(true));
        mockMvc.perform(get("/api/users/" + Long.MAX_VALUE + "/activities")).andExpect(status().isNotFound());
    }

    @Test
    void 리뷰를_고쳐도_활동은_하나이고_피드에는_현재_내용이_보인다() throws Exception {
        long review = createReview(aliceToken);
        authorized(put("/api/reviews/" + review),
                aliceToken, """
                {"rating":2.5,"comment":"고친 감상"}
                """).andExpect(status().isOk());

        authorized(get("/api/feed"), viewerToken)
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].review.rating").value(2.5))
                .andExpect(jsonPath("$.items[0].review.comment").value("고친 감상"));
    }

    @Test
    void 페이지_조회의_쿼리_수는_항목_수와_상관없이_일정하다() throws Exception {
        for (int index = 0; index < 12; index++) {
            createReview(index % 2 == 0 ? aliceToken : bobToken);
            createSongPost(index % 2 == 0 ? bobToken : aliceToken, "추천 " + index);
        }
        statistics.setStatisticsEnabled(true);

        long small = countQueries(() -> feedService.getFeed(viewer.getId(), null, 4));
        long large = countQueries(() -> feedService.getFeed(viewer.getId(), null, 24));
        long profileSmall = countQueries(() -> feedService.getUserActivities(alice.getId(), viewer.getId(), null, 4));
        long profileLarge = countQueries(() -> feedService.getUserActivities(alice.getId(), viewer.getId(), null, 24));

        // 활동 1회 + 리뷰 1회 + 좋아요한 리뷰 1회. 사이에 쓴 글은 피드에 나오지 않아 조회 없음
        assertThat(small).isEqualTo(3);
        assertThat(large).isEqualTo(small);
        // 프로필은 사용자 확인 1회 추가
        assertThat(profileSmall).isEqualTo(4);
        assertThat(profileLarge).isEqualTo(profileSmall);
    }

    @Test
    void 페이지_크기는_상한을_넘지_않는다() throws Exception {
        for (int index = 0; index < FeedService.MAX_PAGE_SIZE + 2; index++) {
            createReview(aliceToken);
        }

        assertThat(readFeed(viewerToken, null, 1000).get("items")).hasSize(FeedService.MAX_PAGE_SIZE);
        assertThat(readFeed(viewerToken, null, 0).get("items")).hasSize(FeedService.DEFAULT_PAGE_SIZE);
    }

    private long countQueries(Runnable action) {
        statistics.clear();
        action.run();
        return statistics.getPrepareStatementCount();
    }

    private List<Long> idsOf(JsonNode page) {
        List<Long> ids = new ArrayList<>();
        for (JsonNode item : page.get("items")) {
            ids.add(item.get("review").get("id").asLong());
        }
        return ids;
    }

    private JsonNode readFeed(String token, Long cursor, int size) throws Exception {
        return readFeed("/api/feed", token, cursor, size);
    }

    private JsonNode readFeed(String path, String token, Long cursor, int size) throws Exception {
        MockHttpServletRequestBuilder request = get(path).param("size", String.valueOf(size));
        if (cursor != null) {
            request.param("cursor", String.valueOf(cursor));
        }
        String body = authorized(request, token).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString();
        return objectMapper.readTree(body);
    }

    private long createReview(String token) throws Exception {
        return idOf(authorized(post("/api/reviews"), token, """
                {"itunesTrackId":%d,"rating":4,"comment":"감상"}
                """.formatted(SEQUENCE.incrementAndGet())).andExpect(status().isCreated()));
    }

    private long createSongPost(String token, String title) throws Exception {
        return idOf(authorized(post("/api/board"), token, """
                {"title":"%s","content":"내용","itunesTrackId":%d}
                """.formatted(title, SEQUENCE.incrementAndGet())).andExpect(status().isCreated()));
    }

    private long createPlainPost(String token, String title) throws Exception {
        return idOf(authorized(post("/api/board"), token, """
                {"title":"%s","content":"내용"}
                """.formatted(title)).andExpect(status().isCreated()));
    }

    private long idOf(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString()).get("id").asLong();
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request, String token) throws Exception {
        return authorized(request, token, null);
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request, String token, String body)
            throws Exception {
        request.header("Authorization", "Bearer " + token);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }
}
