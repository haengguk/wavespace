package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Activity;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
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
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ActivityRepository activityRepository;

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
            // 하루에 몰리면 접히므로 날마다 한 편
            expectedIds.add(0, reviewAt(strangerToken, "2026-12-1%dT10:00".formatted(index)));
            postIds.add(createSongPost(aliceToken, "전체 추천 " + index));
            expectedIds.add(0, reviewAt(aliceToken, "2026-12-1%dT11:00".formatted(index)));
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
            expectedIds.add(0, reviewAt(aliceToken, "2026-12-1%dT10:00".formatted(index)));
            createSongPost(bobToken, "추천 " + index);
            expectedIds.add(0, reviewAt(bobToken, "2026-12-1%dT11:00".formatted(index)));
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

        // 활동 1회 + 별점 묶음 1회 + 접은 글 1회 + 리뷰 1회 + 좋아요한 리뷰 1회. 사이에 쓴 글은 피드에 나오지 않아 조회 없음
        assertThat(small).isEqualTo(5);
        assertThat(large).isEqualTo(small);
        // 프로필은 묶지 않는 대신 사용자 확인 1회
        assertThat(profileSmall).isEqualTo(4);
        assertThat(profileLarge).isEqualTo(profileSmall);
    }

    @Test
    void 같은_날_별점만_준_평가_셋부터_가장_최근_자리에_한_줄로_묶인다() throws Exception {
        long first = rateAt(aliceToken, "2026-12-20T15:00");
        long second = rateAt(aliceToken, "2026-12-20T17:00");
        long bobReview = reviewAt(bobToken, "2026-12-20T18:00");

        // 두 개까지는 하나씩
        assertThat(idsOf(readFeed(viewerToken, null, 20))).containsExactly(bobReview, second, first);
        authorized(get("/api/feed"), viewerToken).andExpect(jsonPath("$.items[1].ratingGroup").doesNotExist());

        long third = rateAt(aliceToken, "2026-12-20T19:00");
        long bobLater = reviewAt(bobToken, "2026-12-20T20:00");
        long fourth = rateAt(aliceToken, "2026-12-20T22:00");

        for (String path : List.of("/api/feed", "/api/feed/all")) {
            authorized(get(path).param("size", "3"), viewerToken)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.items", hasSize(3)))
                    .andExpect(jsonPath("$.items[0].actor.id").value(alice.getId()))
                    .andExpect(jsonPath("$.items[0].createdAt").value("2026-12-20T22:00:00"))
                    // 묶음을 모르는 예전 화면은 가장 최근 평가 하나로 보임
                    .andExpect(jsonPath("$.items[0].review.id").value(fourth))
                    .andExpect(jsonPath("$.items[0].ratingGroup.date").value("2026-12-20"))
                    .andExpect(jsonPath("$.items[0].ratingGroup.count").value(4))
                    .andExpect(jsonPath("$.items[0].ratingGroup.targetType").value("SONG"))
                    .andExpect(jsonPath("$.items[0].ratingGroup.items[*].review.id",
                            contains((int) fourth, (int) third, (int) second, (int) first)))
                    .andExpect(jsonPath("$.items[0].ratingGroup.items[0].review.song.title").exists())
                    .andExpect(jsonPath("$.items[1].review.id").value(bobLater))
                    .andExpect(jsonPath("$.items[1].ratingGroup").doesNotExist())
                    .andExpect(jsonPath("$.items[2].review.id").value(bobReview));
        }
    }

    @Test
    void 글이_있는_리뷰는_묶지_않고_개수에도_넣지_않는다() throws Exception {
        long rated = rateAt(aliceToken, "2026-12-20T10:00");
        long written = reviewAt(aliceToken, "2026-12-20T11:00");
        long titled = createReview(aliceToken, "{\"itunesTrackId\":%d,\"rating\":4,\"headline\":\"한 줄 평\"}");
        moveTo(titled, "2026-12-20T12:00");
        long ratedLater = rateAt(aliceToken, "2026-12-20T13:00");

        // 넷이지만 별점만 준 것은 둘이라 하나씩
        assertThat(idsOf(readFeed(viewerToken, null, 20))).containsExactly(ratedLater, titled, written, rated);

        long ratedLast = rateAt(aliceToken, "2026-12-20T14:00");
        JsonNode grouped = readFeed(viewerToken, null, 20);
        assertThat(idsOf(grouped)).containsExactly(ratedLast, titled, written);
        assertThat(grouped.get("items").get(0).get("ratingGroup").get("count").asInt()).isEqualTo(3);

        // 묶음 안의 평가에 나중에 글을 쓰면 묶음에서 빠져 제자리에 하나로 보임
        authorized(put("/api/reviews/" + rated), aliceToken, """
                {"rating":4,"comment":"뒤늦은 감상"}
                """).andExpect(status().isOk());
        assertThat(idsOf(readFeed(viewerToken, null, 20)))
                .containsExactly(ratedLast, ratedLater, titled, written, rated);
    }

    @Test
    void 날짜가_바뀌거나_사람이_다르면_따로_묶인다() throws Exception {
        for (String time : List.of("21:00", "22:00", "23:50")) {
            rateAt(aliceToken, "2026-12-20T" + time);
        }
        for (String time : List.of("00:10", "09:00", "10:00", "11:00")) {
            rateAt(aliceToken, "2026-12-21T" + time);
            rateAt(bobToken, "2026-12-21T" + time);
        }

        JsonNode items = readFeed(viewerToken, null, 20).get("items");

        assertThat(items).extracting(item -> item.get("actor").get("id").asLong() + " "
                        + item.get("ratingGroup").get("date").asText() + " " + item.get("ratingGroup").get("count"))
                .containsExactly(bob.getId() + " 2026-12-21 4", alice.getId() + " 2026-12-21 4",
                        alice.getId() + " 2026-12-20 3");
    }

    @Test
    void 묶인_평가가_페이지보다_많아도_다음_페이지에_다시_나오지_않는다() throws Exception {
        long oldest = reviewAt(bobToken, "2026-12-19T08:00");
        List<Long> between = new ArrayList<>();
        for (int index = 0; index < 12; index++) {
            rateAt(aliceToken, "2026-12-20T1%d:%02d".formatted(index / 6, index));
            if (index % 4 == 1) {
                between.add(0, reviewAt(bobToken, "2026-12-20T1%d:%02d".formatted(index / 6, index)));
            }
        }

        List<Long> collected = new ArrayList<>();
        Long cursor = null;
        do {
            JsonNode page = readFeed(viewerToken, cursor, 2);
            collected.addAll(idsOf(page));
            cursor = page.get("nextCursor").isNull() ? null : page.get("nextCursor").asLong();
        } while (cursor != null);

        assertThat(collected).hasSize(5).doesNotHaveDuplicates();
        assertThat(collected.subList(1, 4)).containsExactlyElementsOf(between);
        assertThat(collected.get(4)).isEqualTo(oldest);
        assertThat(readFeed(viewerToken, null, 1).get("items").get(0).get("ratingGroup").get("items"))
                .hasSize(6);
    }

    @Test
    void 글_다섯과_별점_셋이면_글_셋과_별점_하나만_펼치고_나머지는_따로_접는다() throws Exception {
        long text1 = reviewAt(aliceToken, "2026-12-20T10:00");
        long rating1 = rateAt(aliceToken, "2026-12-20T10:10");
        long text2 = reviewAt(aliceToken, "2026-12-20T10:20");
        long rating2 = rateAt(aliceToken, "2026-12-20T10:30");
        long text3 = reviewAt(aliceToken, "2026-12-20T10:40");
        long bobReview = reviewAt(bobToken, "2026-12-20T10:45");
        long text4 = reviewAt(aliceToken, "2026-12-20T10:50");
        long rating3 = rateAt(aliceToken, "2026-12-20T11:00");
        long text5 = reviewAt(aliceToken, "2026-12-20T11:10");

        for (String path : List.of("/api/feed", "/api/feed/all")) {
            authorized(get(path).param("size", "5"), viewerToken)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.items[*].review.id",
                            contains((int) text5, (int) rating3, (int) text4, (int) bobReview, (int) text3)))
                    .andExpect(jsonPath("$.items[0].moreReviews").doesNotExist())
                    .andExpect(jsonPath("$.items[1].moreReviews").doesNotExist())
                    .andExpect(jsonPath("$.items[1].ratingGroup.count").value(3))
                    .andExpect(jsonPath("$.items[1].ratingGroup.items[*].review.id",
                            contains((int) rating3, (int) rating2, (int) rating1)))
                    .andExpect(jsonPath("$.items[2].moreReviews").doesNotExist())
                    .andExpect(jsonPath("$.items[3].moreReviews").doesNotExist())
                    .andExpect(jsonPath("$.items[4].ratingGroup").doesNotExist())
                    .andExpect(jsonPath("$.items[4].moreReviews.date").value("2026-12-20"))
                    .andExpect(jsonPath("$.items[4].moreReviews.count").value(2))
                    .andExpect(jsonPath("$.items[4].moreReviews.afterReviewId").value(text3))
                    .andExpect(jsonPath("$.items[4].moreReviews.items[*].id", contains((int) text2, (int) text1)))
                    .andExpect(jsonPath("$.items[4].moreReviews.items[0].song.title").exists());
        }
        assertThat(idsOf(readFeed(viewerToken, null, 20))).hasSize(5);
    }

    @Test
    void 글_리뷰는_하루_세_편까지_그대로이고_날짜와_사람마다_따로_센다() throws Exception {
        List<Long> expected = new ArrayList<>();
        for (String time : List.of("20T21:00", "20T22:00", "20T23:50", "21T00:10", "21T01:00", "21T02:00")) {
            expected.add(0, reviewAt(aliceToken, "2026-12-" + time));
        }
        for (String time : List.of("21T03:00", "21T04:00", "21T05:00")) {
            expected.add(0, reviewAt(bobToken, "2026-12-" + time));
        }

        JsonNode page = readFeed(viewerToken, null, 20);

        assertThat(idsOf(page)).containsExactlyElementsOf(expected);
        assertThat(page.get("items")).allSatisfy(item -> assertThat(item.get("moreReviews").isNull()).isTrue());
    }

    @Test
    void 접은_글은_다음_쪽에도_나오지_않고_앞의_글을_지우면_하나씩_올라온다() throws Exception {
        long oldest = reviewAt(bobToken, "2026-12-19T08:00");
        List<Long> written = new ArrayList<>();
        for (int index = 0; index < 8; index++) {
            written.add(0, reviewAt(aliceToken, "2026-12-20T10:0" + index));
        }

        List<Long> collected = new ArrayList<>();
        Long cursor = null;
        do {
            JsonNode page = readFeed(viewerToken, cursor, 2);
            collected.addAll(idsOf(page));
            cursor = page.get("nextCursor").isNull() ? null : page.get("nextCursor").asLong();
        } while (cursor != null);
        assertThat(collected).containsExactly(written.get(0), written.get(1), written.get(2), oldest);

        authorized(delete("/api/reviews/" + written.get(0)), aliceToken).andExpect(status().isNoContent());
        JsonNode after = readFeed(viewerToken, null, 20);
        assertThat(idsOf(after)).containsExactly(written.get(1), written.get(2), written.get(3), oldest);
        assertThat(after.get("items").get(2).get("moreReviews").get("count").asInt()).isEqualTo(4);
        // 커버로 보일 것만
        assertThat(after.get("items").get(2).get("moreReviews").get("items")).hasSize(3);
    }

    @Test
    void 접은_글은_로그인_없이도_커서로_이어_읽고_이미_보인_글은_빠진다() throws Exception {
        writeAt(aliceToken, "2026-12-19T23:59");
        List<Long> written = new ArrayList<>();
        for (int index = 0; index < 8; index++) {
            written.add(0, writeAt(aliceToken, "2026-12-20T00:0" + index));
        }
        rateAt(aliceToken, "2026-12-20T12:00");
        writeAt(bobToken, "2026-12-20T12:00");
        long deleted = written.remove(5);
        authorized(delete("/api/reviews/" + deleted), aliceToken).andExpect(status().isNoContent());
        long liked = written.get(3);
        authorized(post("/api/reviews/" + liked + "/like"), viewerToken).andExpect(status().isOk());
        // 밥의 글과 앨리스의 별점 다음에 앨리스의 글 셋
        JsonNode rest = readFeed(viewerToken, null, 20).get("items").get(4).get("moreReviews");
        assertThat(rest.get("count").asInt()).isEqualTo(4);
        String path = "/api/reviews/folded?actorId=" + alice.getId() + "&date=" + rest.get("date").asText()
                + "&after=" + rest.get("afterReviewId").asLong();

        List<Long> collected = new ArrayList<>();
        Long cursor = null;
        do {
            String url = path + "&size=3" + (cursor == null ? "" : "&cursor=" + cursor);
            JsonNode page = objectMapper.readTree(mockMvc.perform(get(url)).andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString());
            collected.addAll(idsOf(page));
            cursor = page.get("nextCursor").isNull() ? null : page.get("nextCursor").asLong();
        } while (cursor != null);

        assertThat(collected).containsExactlyElementsOf(written.subList(3, 7));
        authorized(get(path), viewerToken)
                .andExpect(jsonPath("$.items[0].review.liked").value(true))
                .andExpect(jsonPath("$.items[1].review.liked").value(false));
    }

    @Test
    void 접은_글_펼치기는_빠진_값과_잘못된_날짜를_거절하고_없는_사람은_빈_목록이다() throws Exception {
        String actor = String.valueOf(alice.getId());
        mockMvc.perform(get("/api/reviews/folded").param("actorId", actor).param("date", "2026-12-20"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/reviews/folded").param("actorId", actor).param("date", "어제").param("after", "1"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/reviews/folded").param("actorId", String.valueOf(Long.MAX_VALUE))
                        .param("date", "2026-12-20").param("after", String.valueOf(Long.MAX_VALUE)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)));
    }

    @Test
    void 묶음을_펼치면_그날_별점만_준_평가를_커서로_이어_읽는다() throws Exception {
        rateAt(aliceToken, "2026-12-19T23:59");
        List<Long> expected = new ArrayList<>();
        for (int index = 0; index < 5; index++) {
            expected.add(0, rateAt(aliceToken, "2026-12-20T00:0" + index));
        }
        reviewAt(aliceToken, "2026-12-20T12:00");
        long deleted = rateAt(aliceToken, "2026-12-20T13:00");
        authorized(delete("/api/reviews/" + deleted), aliceToken).andExpect(status().isNoContent());
        rateAt(aliceToken, "2026-12-21T00:00");
        rateAt(bobToken, "2026-12-20T12:00");
        String path = "/api/feed/ratings?actorId=" + alice.getId() + "&date=2026-12-20";

        List<Long> collected = new ArrayList<>();
        Long cursor = null;
        do {
            // 팔로우하지 않은 사람도 전체 타임라인에서 펼칠 수 있음
            JsonNode page = readFeed(path, strangerToken, cursor, 2);
            collected.addAll(idsOf(page));
            cursor = page.get("nextCursor").isNull() ? null : page.get("nextCursor").asLong();
        } while (cursor != null);

        assertThat(collected).containsExactlyElementsOf(expected);
    }

    @Test
    void 묶음_펼치기는_로그인이_필요하고_없는_사람과_잘못된_날짜를_구분한다() throws Exception {
        mockMvc.perform(get("/api/feed/ratings").param("actorId", "1").param("date", "2026-12-20"))
                .andExpect(status().isUnauthorized());
        authorized(get("/api/feed/ratings").param("actorId", String.valueOf(Long.MAX_VALUE))
                .param("date", "2026-12-20"), viewerToken).andExpect(status().isNotFound());
        authorized(get("/api/feed/ratings").param("actorId", String.valueOf(alice.getId()))
                .param("date", "어제"), viewerToken).andExpect(status().isBadRequest());
        authorized(get("/api/feed/ratings").param("actorId", String.valueOf(alice.getId())), viewerToken)
                .andExpect(status().isBadRequest());
    }

    @Test
    void 종류가_섞인_묶음은_종류를_비우고_앨범만이면_앨범으로_알린다() throws Exception {
        for (int index = 0; index < 3; index++) {
            rateAlbumAt(alice, "2026-12-20T10:0" + index);
        }
        authorized(get("/api/feed"), viewerToken)
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].ratingGroup.targetType").value("ALBUM"))
                .andExpect(jsonPath("$.items[0].ratingGroup.items[0].review.albumTitle").value("묶음 앨범"));

        rateAt(aliceToken, "2026-12-20T11:00");
        authorized(get("/api/feed"), viewerToken)
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].ratingGroup.count").value(4))
                .andExpect(jsonPath("$.items[0].ratingGroup.targetType").isEmpty());
    }

    @Test
    void 프로필_최근_활동은_묶지_않는다() throws Exception {
        for (int index = 0; index < 4; index++) {
            rateAt(aliceToken, "2026-12-20T10:0" + index);
        }

        mockMvc.perform(get("/api/users/" + alice.getId() + "/activities"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(4)))
                .andExpect(jsonPath("$.items[0].ratingGroup").doesNotExist());
    }

    @Test
    void 페이지_크기는_상한을_넘지_않는다() throws Exception {
        for (int index = 0; index < FeedService.MAX_PAGE_SIZE + 2; index++) {
            reviewAt(aliceToken, LocalDateTime.parse("2026-10-01T10:00").plusDays(index).toString());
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
        return createReview(token, "{\"itunesTrackId\":%d,\"rating\":4,\"comment\":\"감상\"}");
    }

    private long createReview(String token, String body) throws Exception {
        return idOf(authorized(post("/api/reviews"), token, body.formatted(SEQUENCE.incrementAndGet()))
                .andExpect(status().isCreated()));
    }

    private long reviewAt(String token, String createdAt) throws Exception {
        return moveTo(createReview(token), createdAt);
    }

    // 리뷰 화면은 리뷰의 시각, 타임라인은 활동의 시각을 쓰므로 둘 다 옮김
    private long writeAt(String token, String createdAt) throws Exception {
        long reviewId = reviewAt(token, createdAt);
        jdbcTemplate.update("update reviews set created_at = ? where id = ?", LocalDateTime.parse(createdAt), reviewId);
        return reviewId;
    }

    private long rateAt(String token, String createdAt) throws Exception {
        return moveTo(createReview(token, "{\"itunesTrackId\":%d,\"rating\":4}"), createdAt);
    }

    // 묶는 기준이 날짜라 테스트를 돌린 시각에 결과가 달라지지 않도록 활동 시각 고정
    private long moveTo(long reviewId, String createdAt) {
        jdbcTemplate.update("update activities set created_at = ? where review_id = ?",
                LocalDateTime.parse(createdAt), reviewId);
        return reviewId;
    }

    private void rateAlbumAt(User user, String createdAt) {
        transactionTemplate.executeWithoutResult(status -> {
            long number = SEQUENCE.incrementAndGet();
            Album album = new Album();
            album.setItunesCollectionId(number);
            album.setTitle("묶음 앨범");
            album.setArtist("가수");
            Review review = new Review();
            review.setUser(user);
            review.setAlbum(albumRepository.save(album));
            review.setRating(new BigDecimal("4.5"));
            review.setCreatedAt(LocalDateTime.parse(createdAt));
            activityRepository.save(Activity.ofReview(reviewRepository.save(review)));
        });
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
