package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.FollowService;
import io.github.haengguk.wavespace.services.FollowSuggestionService;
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

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class FollowSuggestionApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());
    private static final int OLD_HOURS = 40 * 24;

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
    private FollowSuggestionService followSuggestionService;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private EntityManagerFactory entityManagerFactory;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User viewer;
    private String viewerToken;
    private Statistics statistics;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        // 공유 DB에 남은 다른 테스트의 선호 장르가 순위에 끼지 않도록 제거
        jdbcTemplate.update("DELETE FROM user_preferred_genres");
        viewer = newUser("suggest-viewer");
        viewerToken = jwtUtil.createJwtToken(viewer.getId());
        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
    }

    @AfterEach
    void tearDown() {
        statistics.setStatisticsEnabled(false);
    }

    @Test
    void 겹치는_장르_수_최근_30일_리뷰_수_최신_가입_순으로_정렬한다() throws Exception {
        List<User> ranked = rankingFixture();

        List<Long> ids = suggestionIds(viewerToken, ranked.size());

        // a(겹침 3) → b(겹침 2, 최근 2건) → d·c(겹침 2, 최근 1건, 늦게 가입한 d 먼저) → f(겹침 2, 최근 0건) → e(겹침 1)
        assertThat(ids).containsExactly(ranked.get(0).getId(), ranked.get(1).getId(), ranked.get(3).getId(),
                ranked.get(2).getId(), ranked.get(4).getId(), ranked.get(5).getId());
    }

    @Test
    void 겹치는_장르_이름과_최근_평가한_곡_표지를_근거로_준다() throws Exception {
        List<User> ranked = rankingFixture();

        authorized(get("/api/users/me/follow-suggestions").param("size", "6"), viewerToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(6)))
                .andExpect(jsonPath("$[0].id").value(ranked.get(0).getId()))
                .andExpect(jsonPath("$[0].username").value(ranked.get(0).getUsername()))
                .andExpect(jsonPath("$[0].bio").value(""))
                .andExpect(jsonPath("$[0].overlappingGenres[0]").value("팝"))
                .andExpect(jsonPath("$[0].overlappingGenres[1]").value("록"))
                .andExpect(jsonPath("$[0].overlappingGenres[2]").value("재즈"))
                .andExpect(jsonPath("$[0].overlappingGenres", hasSize(3)))
                .andExpect(jsonPath("$[0].recentSongs", hasSize(0)))
                .andExpect(jsonPath("$[1].recentSongs", hasSize(2)))
                .andExpect(jsonPath("$[1].recentSongs[0].imageUrl").isNotEmpty())
                .andExpect(jsonPath("$[5].overlappingGenres[0]").value("힙합/랩"))
                .andExpect(jsonPath("$[5].recentSongs", hasSize(3)));
    }

    @Test
    void 나와_이미_팔로우한_사람과_탈퇴한_사람은_추천하지_않는다() throws Exception {
        setGenres(viewer, PreferredGenre.POP);
        User followed = newCandidate("suggest-followed", PreferredGenre.POP);
        User withdrawn = newCandidate("suggest-withdrawn", PreferredGenre.POP);
        User stranger = newCandidate("suggest-stranger", PreferredGenre.POP);
        followService.follow(viewer.getId(), followed.getId());
        jdbcTemplate.update("UPDATE users SET deleted_at = now() WHERE id = ?", withdrawn.getId());

        List<Long> ids = suggestionIds(viewerToken, 50);

        assertThat(ids).contains(stranger.getId())
                .doesNotContain(viewer.getId(), followed.getId(), withdrawn.getId());
    }

    @Test
    void 팔로우하면_추천에서_빠진다() throws Exception {
        setGenres(viewer, PreferredGenre.POP);
        User candidate = newCandidate("suggest-candidate", PreferredGenre.POP);
        assertThat(suggestionIds(viewerToken, 50)).contains(candidate.getId());

        followService.follow(viewer.getId(), candidate.getId());

        assertThat(suggestionIds(viewerToken, 50)).doesNotContain(candidate.getId());
    }

    @Test
    void 최근_평가한_곡은_삭제한_리뷰와_내려간_곡을_빼고_최신순_3개만_준다() throws Exception {
        setGenres(viewer, PreferredGenre.POP);
        User candidate = newCandidate("suggest-covers", PreferredGenre.POP);
        String token = jwtUtil.createJwtToken(candidate.getId());
        Created oldest = createReview(token, 5);
        Created older = createReview(token, 4);
        Created hiddenSong = createReview(token, 3);
        Created newer = createReview(token, 2);
        Created deletedReview = createReview(token, 1);
        jdbcTemplate.update("UPDATE songs SET catalog_status = 'UNAVAILABLE' WHERE itunes_track_id = ?",
                hiddenSong.trackId());
        jdbcTemplate.update("UPDATE reviews SET deleted_at = now() WHERE id = ?", deletedReview.reviewId());

        authorized(get("/api/users/me/follow-suggestions").param("size", "1"), viewerToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(candidate.getId()))
                .andExpect(jsonPath("$[0].recentSongs", hasSize(3)))
                .andExpect(jsonPath("$[0].recentSongs[0].title").value("Test Song " + newer.trackId()))
                .andExpect(jsonPath("$[0].recentSongs[1].title").value("Test Song " + older.trackId()))
                .andExpect(jsonPath("$[0].recentSongs[2].title").value("Test Song " + oldest.trackId()));
    }

    @Test
    void 선호_장르가_없어도_오류_없이_추천하고_겹치는_장르는_비어_있다() throws Exception {
        User candidate = newCandidate("suggest-no-genre");
        createReview(jwtUtil.createJwtToken(candidate.getId()), 1);

        String body = authorized(get("/api/users/me/follow-suggestions").param("size", "50"), viewerToken)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();

        JsonNode suggestions = objectMapper.readTree(body);
        assertThat(suggestions).isNotEmpty();
        for (JsonNode suggestion : suggestions) {
            assertThat(suggestion.get("overlappingGenres")).isEmpty();
        }
    }

    @Test
    void 추천_인원은_상한을_넘지_않고_기본값이_적용된다() throws Exception {
        setGenres(viewer, PreferredGenre.POP);
        for (int index = 0; index < 52; index++) {
            newCandidate("suggest-many", PreferredGenre.POP);
        }

        assertThat(suggestionIds(viewerToken, 1000)).hasSize(FollowService.MAX_PAGE_SIZE);
        assertThat(suggestionIds(viewerToken, 0)).hasSize(FollowService.DEFAULT_PAGE_SIZE);
    }

    @Test
    void 추천_조회의_쿼리_수는_후보_수와_상관없이_일정하다() throws Exception {
        rankingFixture();
        statistics.setStatisticsEnabled(true);

        long small = countQueries(() -> followSuggestionService.getSuggestions(viewer.getId(), 2));
        long large = countQueries(() -> followSuggestionService.getSuggestions(viewer.getId(), 6));

        // 내 정보 1 + 내 장르 1 + 후보 id 1 + 후보 사용자 1 + 후보 장르 1 + 표지 리뷰 id 1 + 리뷰·곡 1
        assertThat(small).isEqualTo(7);
        assertThat(large).isEqualTo(small);
    }

    @Test
    void 로그인하지_않으면_추천을_받을_수_없다() throws Exception {
        mockMvc.perform(get("/api/users/me/follow-suggestions")).andExpect(status().isUnauthorized());
    }

    // a: 겹침 3 / b: 겹침 2, 최근 리뷰 2 / c·d: 겹침 2, 최근 리뷰 1 / f: 겹침 2, 40일 전 리뷰만 / e: 겹침 1, 최근 리뷰 5
    private List<User> rankingFixture() throws Exception {
        setGenres(viewer, PreferredGenre.POP, PreferredGenre.ROCK, PreferredGenre.JAZZ, PreferredGenre.KPOP,
                PreferredGenre.HIPHOP);
        User a = newCandidate("suggest-a", PreferredGenre.POP, PreferredGenre.ROCK, PreferredGenre.JAZZ,
                PreferredGenre.CLASSICAL);
        User b = newCandidate("suggest-b", PreferredGenre.POP, PreferredGenre.ROCK);
        User c = newCandidate("suggest-c", PreferredGenre.POP, PreferredGenre.ROCK);
        User d = newCandidate("suggest-d", PreferredGenre.POP, PreferredGenre.ROCK);
        User f = newCandidate("suggest-f", PreferredGenre.POP, PreferredGenre.ROCK);
        User e = newCandidate("suggest-e", PreferredGenre.HIPHOP);
        createReviews(b, 2, 1);
        createReviews(c, 1, 1);
        createReviews(d, 1, 1);
        createReviews(f, 3, OLD_HOURS);
        createReviews(e, 5, 1);
        return List.of(a, b, c, d, f, e);
    }

    private void createReviews(User user, int count, int ageHours) throws Exception {
        String token = jwtUtil.createJwtToken(user.getId());
        for (int index = 0; index < count; index++) {
            createReview(token, ageHours);
        }
    }

    private record Created(long reviewId, long trackId) {
    }

    // 리뷰를 만든 뒤 표지를 채우고 작성 시각을 ageHours 시간 전으로 맞춤. 스텁 곡에는 표지가 없음
    private Created createReview(String token, int ageHours) throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        String body = authorized(post("/api/reviews"), token, """
                {"itunesTrackId":%d,"rating":4,"comment":"감상"}
                """.formatted(trackId)).andExpect(status().isCreated()).andReturn().getResponse()
                .getContentAsString();
        long reviewId = objectMapper.readTree(body).get("id").asLong();
        jdbcTemplate.update("UPDATE songs SET image_url = ? WHERE itunes_track_id = ?",
                "https://images.test/" + trackId + ".jpg", trackId);
        jdbcTemplate.update("UPDATE reviews SET created_at = now() - (? * interval '1 hour') WHERE id = ?",
                ageHours, reviewId);
        return new Created(reviewId, trackId);
    }

    private long countQueries(Runnable action) {
        statistics.clear();
        action.run();
        return statistics.getPrepareStatementCount();
    }

    private List<Long> suggestionIds(String token, int size) throws Exception {
        String body = authorized(get("/api/users/me/follow-suggestions").param("size", String.valueOf(size)), token)
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        List<Long> ids = new ArrayList<>();
        for (JsonNode suggestion : objectMapper.readTree(body)) {
            ids.add(suggestion.get("id").asLong());
        }
        return ids;
    }

    private User newCandidate(String prefix, PreferredGenre... genres) {
        User user = newUser(prefix);
        if (genres.length > 0) {
            setGenres(user, genres);
        }
        return user;
    }

    private void setGenres(User user, PreferredGenre... genres) {
        Set<PreferredGenre> selected = EnumSet.noneOf(PreferredGenre.class);
        selected.addAll(List.of(genres));
        transactionTemplate.executeWithoutResult(status -> {
            User managed = userRepository.findById(user.getId()).orElseThrow();
            managed.replacePreferredGenres(selected);
        });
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
