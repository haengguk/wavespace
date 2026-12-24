package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class SongDetailApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private String firstToken;
    private String secondToken;
    private String thirdToken;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        firstToken = newUserToken();
        secondToken = newUserToken();
        thirdToken = newUserToken();
    }

    @Test
    void 리뷰가_없는_곡은_모든_평점이_0이다() throws Exception {
        long reviewId = createReview(firstToken, SEQUENCE.incrementAndGet(), 4);
        long songId = songIdOf(firstToken, reviewId);
        authorized(delete("/api/reviews/" + reviewId), firstToken, null)
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/songs/" + songId + "/ratings"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reviewCount").value(0))
                .andExpect(jsonPath("$.averageRating").value(0.0))
                .andExpect(jsonPath("$.distribution", hasSize(10)))
                .andExpect(jsonPath("$.distribution[*].count", everyItem(is(0))));
    }

    @Test
    void 평점_분포와_평균을_계산한다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long firstReviewId = createReview(firstToken, trackId, 3.5);
        createReview(secondToken, trackId, 5);
        createReview(thirdToken, trackId, 4.5);
        long songId = songIdOf(firstToken, firstReviewId);

        mockMvc.perform(get("/api/songs/" + songId + "/ratings"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.songId").value(songId))
                .andExpect(jsonPath("$.reviewCount").value(3))
                .andExpect(jsonPath("$.averageRating").value(4.3))
                .andExpect(jsonPath("$.distribution", hasSize(10)))
                .andExpect(jsonPath("$.distribution[0].rating").value(0.5))
                .andExpect(jsonPath("$.distribution[5].count").value(0))
                .andExpect(jsonPath("$.distribution[6].rating").value(3.5))
                .andExpect(jsonPath("$.distribution[6].count").value(1))
                .andExpect(jsonPath("$.distribution[8].count").value(1))
                .andExpect(jsonPath("$.distribution[9].rating").value(5.0))
                .andExpect(jsonPath("$.distribution[9].count").value(1));
    }

    @Test
    void 삭제한_리뷰는_분포와_평균에서_빠진다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long firstReviewId = createReview(firstToken, trackId, 3);
        createReview(secondToken, trackId, 5);
        long songId = songIdOf(firstToken, firstReviewId);

        authorized(delete("/api/reviews/" + firstReviewId), firstToken, null)
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/songs/" + songId + "/ratings"))
                .andExpect(jsonPath("$.reviewCount").value(1))
                .andExpect(jsonPath("$.averageRating").value(5.0))
                .andExpect(jsonPath("$.distribution[5].count").value(0))
                .andExpect(jsonPath("$.distribution[9].count").value(1));
    }

    @Test
    void 없는_곡의_평점_분포는_404이다() throws Exception {
        mockMvc.perform(get("/api/songs/" + Long.MAX_VALUE + "/ratings"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void 저장되지_않은_곡은_iTunes_조회_결과를_저장_없이_돌려준다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();

        mockMvc.perform(get("/api/songs/itunes/" + trackId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(nullValue()))
                .andExpect(jsonPath("$.itunesTrackId").value(trackId))
                .andExpect(jsonPath("$.title").value("Test Song " + trackId))
                .andExpect(jsonPath("$.reviewCount").value(0));

        // 조회만으로는 곡이 저장되지 않아 첫 리뷰가 곡을 만든다
        long reviewId = createReview(firstToken, trackId, 4);
        long songId = songIdOf(firstToken, reviewId);
        mockMvc.perform(get("/api/songs/itunes/" + trackId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(songId))
                .andExpect(jsonPath("$.reviewCount").value(1));
    }

    @Test
    void 곡이_처음_저장될_때_재생_시간도_함께_저장된다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();

        mockMvc.perform(get("/api/songs/itunes/" + trackId))
                .andExpect(jsonPath("$.durationMs").value(215000));

        long songId = songIdOf(firstToken, createReview(firstToken, trackId, 4));
        clearInvocations(musicSearchService);
        mockMvc.perform(get("/api/songs/" + songId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.durationMs").value(215000));
    }

    @Test
    void 재생_시간을_모르는_곡은_durationMs가_null이다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        when(musicSearchService.lookupTrack(trackId)).thenAnswer(invocation -> {
            ItunesResultDto result = new ItunesResultDto();
            result.setTrackId(trackId);
            result.setTrackName("No Duration");
            result.setArtistName("Test Artist");
            return Optional.of(result);
        });

        long songId = songIdOf(firstToken, createReview(firstToken, trackId, 4));
        mockMvc.perform(get("/api/songs/" + songId))
                .andExpect(jsonPath("$.durationMs").value(nullValue()));
    }

    @Test
    void 저장된_곡은_iTunes를_다시_조회하지_않는다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        createReview(firstToken, trackId, 4);
        clearInvocations(musicSearchService);

        mockMvc.perform(get("/api/songs/itunes/" + trackId))
                .andExpect(status().isOk());

        verify(musicSearchService, never()).lookupTrack(anyLong());
    }

    @Test
    void iTunes에도_없는_곡은_404이다() throws Exception {
        when(musicSearchService.lookupTrack(anyLong())).thenReturn(Optional.empty());

        mockMvc.perform(get("/api/songs/itunes/" + SEQUENCE.incrementAndGet()))
                .andExpect(status().isNotFound());
    }

    @Test
    void 곡_상태에_내_리뷰가_포함된다() throws Exception {
        long reviewId = createReview(firstToken, SEQUENCE.incrementAndGet(), 4);
        long songId = songIdOf(firstToken, reviewId);

        authorized(get("/api/songs/" + songId + "/status"), firstToken, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reviewed").value(true))
                .andExpect(jsonPath("$.myReview.id").value(reviewId))
                .andExpect(jsonPath("$.myReview.rating").value(4.0));

        authorized(delete("/api/reviews/" + reviewId), firstToken, null)
                .andExpect(status().isNoContent());

        authorized(get("/api/songs/" + songId + "/status"), firstToken, null)
                .andExpect(jsonPath("$.reviewed").value(false))
                .andExpect(jsonPath("$.myReview").value(nullValue()));
    }

    @Test
    void 비로그인_곡_상태에는_내_리뷰가_없다() throws Exception {
        long songId = songIdOf(firstToken, createReview(firstToken, SEQUENCE.incrementAndGet(), 4));

        mockMvc.perform(get("/api/songs/" + songId + "/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reviewed").value(false))
                .andExpect(jsonPath("$.myReview").value(nullValue()));
    }

    @Test
    void 다른_사용자의_리뷰는_내_리뷰로_나오지_않는다() throws Exception {
        long songId = songIdOf(firstToken, createReview(firstToken, SEQUENCE.incrementAndGet(), 4));

        authorized(get("/api/songs/" + songId + "/status"), secondToken, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reviewed").value(false))
                .andExpect(jsonPath("$.myReview").value(nullValue()));
    }

    // 나라마다 번호가 다른 같은 곡에 한 명씩 평가한 경우
    @Test
    void 같은_곡의_두_판은_어느_화면에서든_합친_평가와_내_평가를_보여준다() throws Exception {
        long koreanTrackId = SEQUENCE.incrementAndGet();
        long americanTrackId = SEQUENCE.incrementAndGet();
        ItunesLookupStub.stubSameSong(musicSearchService, SEQUENCE.incrementAndGet(), koreanTrackId, americanTrackId);
        long firstReviewId = createReview(firstToken, koreanTrackId, 4);
        long secondReviewId = createReview(secondToken, americanTrackId, 5);
        long koreanId = songIdOf(firstToken, firstReviewId);
        long americanId = songIdOf(secondToken, secondReviewId);

        for (long songId : new long[]{koreanId, americanId}) {
            mockMvc.perform(get("/api/songs/" + songId))
                    .andExpect(jsonPath("$.reviewCount").value(2))
                    .andExpect(jsonPath("$.averageRating").value(4.5));
            mockMvc.perform(get("/api/songs/" + songId + "/ratings"))
                    .andExpect(jsonPath("$.reviewCount").value(2))
                    .andExpect(jsonPath("$.writtenReviewCount").value(2))
                    .andExpect(jsonPath("$.averageRating").value(4.5))
                    .andExpect(jsonPath("$.distribution[7].count").value(1))
                    .andExpect(jsonPath("$.distribution[9].count").value(1));
            mockMvc.perform(get("/api/reviews").param("songId", String.valueOf(songId)))
                    .andExpect(jsonPath("$.content[*].id", containsInAnyOrder((int) firstReviewId,
                            (int) secondReviewId)));
            mockMvc.perform(get("/api/reviews").param("songId", String.valueOf(songId)).param("rating", "5"))
                    .andExpect(jsonPath("$.content[*].id", contains((int) secondReviewId)));
            authorized(get("/api/songs/" + songId + "/status"), firstToken, null)
                    .andExpect(jsonPath("$.reviewed").value(true))
                    .andExpect(jsonPath("$.myReview.id").value(firstReviewId));
            authorized(get("/api/songs/" + songId + "/status"), thirdToken, null)
                    .andExpect(jsonPath("$.reviewed").value(false));
        }
        // 다른 판에 이미 평가한 사람은 같은 곡에 또 쓸 수 없음
        authorized(post("/api/reviews"), firstToken, """
                {"itunesTrackId":%d,"title":"Test Song","artist":"Test Artist","rating":5,"comment":"감상"}
                """.formatted(americanTrackId))
                .andExpect(status().isConflict());
    }

    @Test
    void 저장되지_않은_판은_저장하지_않고_평가를_볼_다른_판의_번호를_준다() throws Exception {
        long koreanTrackId = SEQUENCE.incrementAndGet();
        long americanTrackId = SEQUENCE.incrementAndGet();
        ItunesLookupStub.stubSameSong(musicSearchService, SEQUENCE.incrementAndGet(), koreanTrackId, americanTrackId);
        mockMvc.perform(get("/api/songs/itunes/" + koreanTrackId))
                .andExpect(jsonPath("$.ratingSongId").value(nullValue()));
        long koreanId = songIdOf(firstToken, createReview(firstToken, koreanTrackId, 4));

        for (int visit = 0; visit < 2; visit++) {
            mockMvc.perform(get("/api/songs/itunes/" + americanTrackId))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(nullValue()))
                    .andExpect(jsonPath("$.ratingSongId").value(koreanId));
        }
        mockMvc.perform(get("/api/songs/itunes/" + koreanTrackId))
                .andExpect(jsonPath("$.id").value(koreanId))
                .andExpect(jsonPath("$.ratingSongId").value(koreanId));

        long americanId = songIdOf(secondToken, createReview(secondToken, americanTrackId, 5));
        mockMvc.perform(get("/api/songs/itunes/" + americanTrackId))
                .andExpect(jsonPath("$.id").value(americanId))
                .andExpect(jsonPath("$.ratingSongId").value(americanId))
                .andExpect(jsonPath("$.reviewCount").value(2));
    }

    // 좋아요와 나중에 듣기는 판마다 그대로
    @Test
    void 좋아요와_나중에_듣기는_다른_판에_옮겨지지_않는다() throws Exception {
        long koreanTrackId = SEQUENCE.incrementAndGet();
        long americanTrackId = SEQUENCE.incrementAndGet();
        ItunesLookupStub.stubSameSong(musicSearchService, SEQUENCE.incrementAndGet(), koreanTrackId, americanTrackId);
        long koreanId = songIdOf(firstToken, createReview(firstToken, koreanTrackId, 4));
        long americanId = songIdOf(secondToken, createReview(secondToken, americanTrackId, 5));

        authorized(post("/api/songs/" + koreanId + "/like"), thirdToken, null).andExpect(status().isOk());

        authorized(get("/api/songs/" + koreanId + "/status"), thirdToken, null)
                .andExpect(jsonPath("$.liked").value(true));
        authorized(get("/api/songs/" + americanId + "/status"), thirdToken, null)
                .andExpect(jsonPath("$.liked").value(false));
    }

    private String newUserToken() {
        User user = userRepository.save(new User("song-detail-" + SEQUENCE.incrementAndGet(), "encoded"));
        return jwtUtil.createJwtToken(user.getId());
    }

    private long createReview(String token, long itunesTrackId, double rating) throws Exception {
        JsonNode body = json(authorized(post("/api/reviews"), token, """
                {"itunesTrackId":%d,"title":"Test Song","artist":"Test Artist","rating":%s,"comment":"감상"}
                """.formatted(itunesTrackId, rating))
                .andExpect(status().isCreated()));
        return body.get("id").asLong();
    }

    private long songIdOf(String token, long reviewId) throws Exception {
        JsonNode reviews = json(authorized(get("/api/users/me/reviews"), token, null));
        for (JsonNode review : reviews) {
            if (review.get("id").asLong() == reviewId) {
                return review.get("songId").asLong();
            }
        }
        throw new IllegalStateException("작성한 리뷰를 찾지 못했습니다.");
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request, String token, String body) throws Exception {
        request.header("Authorization", "Bearer " + token);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }

    private JsonNode json(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
    }
}
