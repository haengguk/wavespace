package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.ReportTargetType;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.ReportTarget;
import io.github.haengguk.wavespace.services.ReportTargetLoader;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static io.github.haengguk.wavespace.support.AuthTestClient.IP_HEADER;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 만든 사용자·아티스트·곡에 딸린 행만 지워 다른 테스트 데이터는 건드리지 않음
@PostgreSqlIntegrationTest
class ArtistReviewApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000_000L + 7_000_000_000L);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private NamedParameterJdbcTemplate jdbcTemplate;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ReportTargetLoader reportTargetLoader;

    @MockitoBean
    private ItunesClient itunesClient;

    private final List<Long> userIds = new ArrayList<>();
    private final List<Long> itunesArtistIds = new ArrayList<>();
    private final List<Long> songIds = new ArrayList<>();

    private User alice;
    private User bob;
    private String aliceToken;
    private String bobToken;

    @BeforeEach
    void setUp() {
        alice = newUser("art-alice");
        bob = newUser("art-bob");
        aliceToken = jwtUtil.createJwtToken(alice.getId());
        bobToken = jwtUtil.createJwtToken(bob.getId());
    }

    @AfterEach
    void tearDown() {
        Map<String, Object> params = Map.of("users", userIds, "artists", itunesArtistIds,
                "songs", songIds.isEmpty() ? List.of(-1L) : songIds);
        jdbcTemplate.update("DELETE FROM notifications WHERE recipient_id IN (:users) OR actor_id IN (:users)", params);
        jdbcTemplate.update("DELETE FROM review_likes WHERE user_id IN (:users)"
                + " OR review_id IN (SELECT id FROM reviews WHERE user_id IN (:users))", params);
        jdbcTemplate.update("DELETE FROM activities WHERE actor_id IN (:users)", params);
        jdbcTemplate.update("DELETE FROM reviews WHERE user_id IN (:users)", params);
        jdbcTemplate.update("DELETE FROM songs WHERE id IN (:songs)", params);
        jdbcTemplate.update("DELETE FROM artists WHERE itunes_artist_id IN (:artists)", params);
        jdbcTemplate.update("DELETE FROM users WHERE id IN (:users)", params);
    }

    @Test
    void 평가가_없으면_외부_조회_없이_빈_요약을_돌려준다() throws Exception {
        long unknown = nextId();
        itunesArtistIds.add(unknown);

        JsonNode ratings = readJson(mockMvc.perform(get("/api/artists/{name}/ratings", "없는 가수")
                .param("artistId", String.valueOf(unknown))).andExpect(status().isOk()));
        assertThat(ratings.get("itunesArtistId").asLong()).isEqualTo(unknown);
        assertThat(ratings.get("reviewCount").asLong()).isZero();
        assertThat(ratings.get("averageRating").asDouble()).isZero();
        assertThat(ratings.get("distribution")).hasSize(10);
        assertThat(ratings.get("myReview").isNull()).isTrue();

        JsonNode reviews = readJson(mockMvc.perform(get("/api/artists/{name}/reviews", "없는 가수")
                .param("artistId", String.valueOf(unknown))).andExpect(status().isOk()));
        assertThat(reviews.get("totalElements").asLong()).isZero();
        verify(itunesClient, never()).searchAlbums(anyString());
    }

    @Test
    void 아티스트를_평가하면_읽을_때_세고_내_평가는_로그인한_본인에게만_보인다() throws Exception {
        Artist artist = artist("평가 가수");

        JsonNode created = readJson(writeReview(artist, aliceToken, """
                {"rating":4.5,"headline":"최고","comment":"라이브가 좋음"}
                """).andExpect(status().isCreated()));
        writeReview(artist, bobToken, """
                {"rating":3}
                """).andExpect(status().isCreated());

        assertThat(created.get("targetType").asText()).isEqualTo("ARTIST");
        assertThat(created.get("itunesArtistId").asLong()).isEqualTo(artist.getItunesArtistId());
        assertThat(created.get("artistName").asText()).isEqualTo("평가 가수");
        assertThat(created.get("songId").isNull()).isTrue();
        assertThat(created.get("itunesCollectionId").isNull()).isTrue();
        long reviewId = created.get("id").asLong();
        assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM activities WHERE review_id = :id",
                Map.of("id", reviewId), Long.class)).isEqualTo(1);

        JsonNode anonymous = readJson(ratings(artist, null).andExpect(status().isOk()));
        assertThat(anonymous.get("reviewCount").asLong()).isEqualTo(2);
        // (9 + 6) / 2 / 2 = 3.75 → 소수 첫째 자리 반올림
        assertThat(anonymous.get("averageRating").asDouble()).isEqualTo(3.8);
        assertThat(bucket(anonymous, "4.5")).isEqualTo(1);
        assertThat(bucket(anonymous, "3.0")).isEqualTo(1);
        assertThat(anonymous.get("myReview").isNull()).isTrue();

        JsonNode mine = readJson(ratings(artist, aliceToken).andExpect(status().isOk()));
        assertThat(mine.get("myReview").get("id").asLong()).isEqualTo(reviewId);
        assertThat(mine.get("myReview").get("headline").asText()).isEqualTo("최고");
    }

    @Test
    void 같은_아티스트는_한_번만_평가하고_지우면_다시_쓸_수_있다() throws Exception {
        Artist artist = artist("중복 가수");
        long reviewId = readJson(writeReview(artist, aliceToken, """
                {"rating":4}
                """).andExpect(status().isCreated())).get("id").asLong();

        writeReview(artist, aliceToken, """
                {"rating":2}
                """).andExpect(status().isConflict());

        authorized(delete("/api/reviews/{id}", reviewId), aliceToken, null).andExpect(status().isNoContent());
        writeReview(artist, aliceToken, """
                {"rating":2}
                """).andExpect(status().isCreated());
    }

    @Test
    void 잘못된_요청은_거절한다() throws Exception {
        Artist artist = artist("검증 가수");

        authorized(post("/api/artists/{name}/reviews", artist.getName()), aliceToken, """
                {"rating":4}
                """).andExpect(status().isBadRequest());
        writeReview(artist, aliceToken, """
                {"rating":4.3}
                """).andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/artists/{name}/reviews", artist.getName())
                        .param("artistId", String.valueOf(artist.getItunesArtistId()))
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"rating":4}
                                """))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/artists/{name}/reviews", artist.getName())
                        .param("artistId", String.valueOf(artist.getItunesArtistId())).param("sort", "likes"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/artists/{name}/ratings", artist.getName())).andExpect(status().isBadRequest());
    }

    @Test
    void 등록되지_않은_아티스트는_iTunes에서_확인된_표기로_등록한_뒤_평가한다() throws Exception {
        long itunesArtistId = nextId();
        itunesArtistIds.add(itunesArtistId);
        when(itunesClient.searchAlbums("new jeans")).thenReturn(List.of(
                itunesAlbum(itunesArtistId, "NewJeans"), itunesAlbum(itunesArtistId, "NewJeans"),
                itunesAlbum(nextId(), "다른 가수")));

        JsonNode created = readJson(authorized(post("/api/artists/{name}/reviews", "new jeans")
                .param("artistId", String.valueOf(itunesArtistId)), aliceToken, """
                {"rating":5}
                """).andExpect(status().isCreated()));

        assertThat(created.get("artistName").asText()).isEqualTo("NewJeans");
        assertThat(artistRepository.findByItunesArtistId(itunesArtistId)).get()
                .extracting(Artist::getName).isEqualTo("NewJeans");
    }

    @Test
    void iTunes에서_확인되지_않은_아티스트는_등록하지_않고_400() throws Exception {
        long itunesArtistId = nextId();
        itunesArtistIds.add(itunesArtistId);
        when(itunesClient.searchAlbums("가짜 가수")).thenReturn(List.of(itunesAlbum(nextId(), "가짜 가수")));

        authorized(post("/api/artists/{name}/reviews", "가짜 가수")
                .param("artistId", String.valueOf(itunesArtistId)), aliceToken, """
                {"rating":5}
                """).andExpect(status().isBadRequest());

        assertThat(artistRepository.findByItunesArtistId(itunesArtistId)).isEmpty();
    }

    @Test
    void 리뷰_탭은_본문이_있는_리뷰만_인기순_또는_최신순으로_보여_준다() throws Exception {
        Artist artist = artist("목록 가수");
        User carol = newUser("art-carol");
        long first = createReview(artist, aliceToken, "첫 리뷰");
        long liked = createReview(artist, bobToken, "좋아요 받은 리뷰");
        createReview(artist, jwtUtil.createJwtToken(carol.getId()), null);
        authorized(post("/api/reviews/{id}/like", liked), aliceToken, null).andExpect(status().isOk());

        assertThat(reviewIds(artist, "popular")).containsExactly(liked, first);
        assertThat(reviewIds(artist, "recent")).containsExactly(liked, first);
        assertThat(reviewIds(artist, null)).containsExactly(liked, first);
        // 별점만 남긴 평가도 요약에는 셈
        assertThat(readJson(ratings(artist, null)).get("reviewCount").asLong()).isEqualTo(3);
    }

    @Test
    void 별점을_고르면_그_별점의_글_있는_리뷰만_정렬과_쪽수를_지켜_돌려준다() throws Exception {
        Artist artist = artist("필터 가수");
        long older = createReview(artist, aliceToken, "4.5", "먼저 쓴 리뷰");
        long newer = createReview(artist, bobToken, "4.5", "나중에 쓴 리뷰");
        createReview(artist, tokenOf("art-carol"), "4.5", null);
        createReview(artist, tokenOf("art-dave"), "3", "다른 별점 리뷰");
        authorized(post("/api/reviews/{id}/like", older), bobToken, null).andExpect(status().isOk());

        assertThat(reviewIds(artist, "recent", "rating", "4.5")).containsExactly(newer, older);
        assertThat(reviewIds(artist, "popular", "rating", "4.5")).containsExactly(older, newer);
        assertThat(reviewIds(artist, "recent", "rating", "4.5", "size", "1", "page", "1")).containsExactly(older);
        assertThat(reviewIds(artist, "recent", "rating", "2")).isEmpty();
        // 별점만 남긴 평가도 분포에는 셈
        assertThat(bucket(readJson(ratings(artist, null)), "4.5")).isEqualTo(3);
        assertThat(reviewIds(artist, "recent")).hasSize(3);
    }

    @Test
    void 별점_필터는_반_단위가_아니거나_범위를_벗어나면_400이다() throws Exception {
        Artist artist = artist("필터 검증 가수");
        createReview(artist, aliceToken, "4.3은 없는 별점");

        for (String rating : List.of("4.3", "0", "5.5", "-1", "별")) {
            mockMvc.perform(get("/api/artists/{name}/reviews", artist.getName())
                            .param("artistId", String.valueOf(artist.getItunesArtistId())).param("rating", rating))
                    .andExpect(status().isBadRequest());
        }
        // 저장되지 않은 아티스트라도 잘못된 별점은 같은 400
        mockMvc.perform(get("/api/artists/{name}/reviews", "없는 가수")
                        .param("artistId", String.valueOf(nextId())).param("rating", "4.3"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 상세는_아티스트_대상과_읽을_때_센_평가를_내려_주고_수정은_기존_리뷰_API를_쓴다() throws Exception {
        Artist artist = artist("상세 가수");
        long reviewId = createReview(artist, aliceToken, "처음 생각");
        createReview(artist, bobToken, "다른 생각");

        authorized(put("/api/reviews/{id}", reviewId), aliceToken, """
                {"rating":2,"comment":"바뀐 생각"}
                """).andExpect(status().isOk());

        JsonNode detail = readJson(mockMvc.perform(get("/api/reviews/{id}", reviewId)).andExpect(status().isOk()));
        JsonNode target = detail.get("target");
        assertThat(target.get("type").asText()).isEqualTo("ARTIST");
        assertThat(target.get("itunesId").asLong()).isEqualTo(artist.getItunesArtistId());
        assertThat(target.get("title").asText()).isEqualTo("상세 가수");
        assertThat(target.get("songId").isNull()).isTrue();
        assertThat(target.get("imageUrl").isNull()).isTrue();
        assertThat(target.get("reviewCount").asInt()).isEqualTo(2);
        // (4 + 8) / 2 / 2 = 3.0
        assertThat(target.get("averageRating").asDouble()).isEqualTo(3.0);
        assertThat(detail.get("comment").asText()).isEqualTo("바뀐 생각");
        assertThat(detail.get("listening").isNull()).isTrue();

        authorized(put("/api/reviews/{id}", reviewId), bobToken, """
                {"rating":5}
                """).andExpect(status().isForbidden());
    }

    @Test
    void 사진을_찾은_아티스트의_리뷰는_활동_목록_상세에_사진과_크레딧을_싣고_없으면_null() throws Exception {
        Artist withPhoto = artist("사진 가수");
        withPhoto.applyFoundImage("Q9", "Singer live.jpg", "김사진", "CC BY 4.0",
                "https://creativecommons.org/licenses/by/4.0", LocalDateTime.now());
        artistRepository.saveAndFlush(withPhoto);
        Artist withoutPhoto = artist("사진 없는 가수");
        long photoReviewId = createReview(withPhoto, aliceToken, "사진 있는 평");
        long plainReviewId = createReview(withoutPhoto, aliceToken, "사진 없는 평");

        JsonNode activities = readJson(mockMvc.perform(get("/api/users/{id}/activities", alice.getId()))
                .andExpect(status().isOk())).get("items");
        JsonNode photoImage = reviewIn(activities, photoReviewId).get("artistImage");
        assertThat(photoImage.get("fileName").asText()).isEqualTo("Singer live.jpg");
        assertThat(photoImage.get("author").asText()).isEqualTo("김사진");
        assertThat(photoImage.get("license").asText()).isEqualTo("CC BY 4.0");
        assertThat(reviewIn(activities, plainReviewId).get("artistImage").isNull()).isTrue();

        JsonNode reviews = readJson(mockMvc.perform(get("/api/users/{id}/reviews", alice.getId()))
                .andExpect(status().isOk())).get("content");
        assertThat(findById(reviews, photoReviewId).get("artistImage").get("fileName").asText())
                .isEqualTo("Singer live.jpg");
        assertThat(findById(reviews, plainReviewId).get("artistImage").isNull()).isTrue();

        JsonNode target = readJson(mockMvc.perform(get("/api/reviews/{id}", photoReviewId))
                .andExpect(status().isOk())).get("target");
        assertThat(target.get("imageUrl").isNull()).isTrue();
        assertThat(target.get("artistImage").get("licenseUrl").asText())
                .isEqualTo("https://creativecommons.org/licenses/by/4.0");
    }

    @Test
    void 리뷰_상세는_아티스트의_머리_배경을_싣고_배경이_없거나_곡_리뷰면_null() throws Exception {
        Artist withBanner = artist("배경 가수");
        withBanner.applyFoundBanner("Stage wide.jpg", "이무대", "CC BY 2.0",
                "https://creativecommons.org/licenses/by/2.0", LocalDateTime.now());
        artistRepository.saveAndFlush(withBanner);
        long bannerReviewId = createReview(withBanner, aliceToken, "배경 있는 평");
        long plainReviewId = createReview(artist("배경 없는 가수"), aliceToken, "배경 없는 평");
        long songReviewId = songReview(song("배경 가수의 곡", withBanner), alice, "4");

        JsonNode banner = reviewTarget(bannerReviewId).get("artistBanner");
        assertThat(banner.get("source").asText()).isEqualTo("WIKIMEDIA");
        assertThat(banner.get("fileName").asText()).isEqualTo("Stage wide.jpg");
        assertThat(banner.get("author").asText()).isEqualTo("이무대");
        assertThat(banner.get("license").asText()).isEqualTo("CC BY 2.0");
        assertThat(banner.get("focusY").asInt()).isEqualTo(Artist.DEFAULT_BANNER_FOCUS_Y);

        assertThat(reviewTarget(plainReviewId).get("artistBanner").isNull()).isTrue();
        assertThat(reviewTarget(songReviewId).get("artistBanner").isNull()).isTrue();
    }

    @Test
    void 평가_기록은_종류로_거르고_별점순으로_정렬하며_모르는_정렬은_최근순() throws Exception {
        Artist artist = artist("기록 가수");
        long artistReviewId = createReview(artist, aliceToken, null);
        long highSongId = songReview(song("높은 곡", artist), alice, "4.5");
        long lowSongId = songReview(song("낮은 곡", artist), alice, "2");

        assertThat(historyIds(alice, "type", "SONG", "sort", "ratingHalf,desc"))
                .containsExactly(highSongId, lowSongId);
        assertThat(historyIds(alice, "type", "ARTIST")).containsExactly(artistReviewId);
        assertThat(historyIds(alice, "sort", "ratingHalf,asc"))
                .containsExactly(lowSongId, artistReviewId, highSongId);
        assertThat(historyIds(alice, "sort", "user.password,desc"))
                .containsExactly(lowSongId, highSongId, artistReviewId);
        mockMvc.perform(get("/api/users/{id}/reviews", alice.getId()).param("type", "VIDEO"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 알림_활동_신고_공유_미리보기가_아티스트_리뷰를_대상_이름으로_보여_준다() throws Exception {
        Artist artist = artist("연결 가수");
        Song song = song("연결 곡", artist);
        song.applyReviewStats(4, 1.0);
        songRepository.save(song);
        long reviewId = createReview(artist, aliceToken, "아티스트 평");
        authorized(post("/api/reviews/{id}/like", reviewId), bobToken, null).andExpect(status().isOk());

        JsonNode notification = readJson(authorized(get("/api/notifications"), aliceToken, null)
                .andExpect(status().isOk())).get("items").get(0);
        assertThat(notification.get("target").get("targetType").asText()).isEqualTo("ARTIST");
        assertThat(notification.get("target").get("title").asText()).isEqualTo("연결 가수");
        assertThat(notification.get("target").get("itunesId").asLong()).isEqualTo(artist.getItunesArtistId());

        JsonNode activity = readJson(mockMvc.perform(get("/api/users/{id}/activities", alice.getId()))
                .andExpect(status().isOk())).get("items").get(0).get("review");
        assertThat(activity.get("targetType").asText()).isEqualTo("ARTIST");
        assertThat(activity.get("artistName").asText()).isEqualTo("연결 가수");
        assertThat(activity.get("song").isNull()).isTrue();

        ReportTarget reportTarget = reportTargetLoader.loadAll(Map.of(ReportTargetType.REVIEW, List.of(reviewId)))
                .values().iterator().next();
        assertThat(reportTarget.title()).isEqualTo("연결 가수");
        assertThat(reportTarget.deleted()).isFalse();

        JsonNode reviewPreview = readJson(mockMvc.perform(get("/api/og/reviews/{id}", reviewId)
                .header(IP_HEADER, uniqueIp())).andExpect(status().isOk()));
        assertThat(reviewPreview.get("title").asText()).contains("연결 가수");
        assertThat(reviewPreview.get("image").isNull()).isTrue();

        // 곡 평가(1.0, 4개)보다 아티스트 직접 평가가 앞섬
        JsonNode artistPreview = readJson(mockMvc.perform(get("/api/og/artists/{name}", "연결 가수")
                .header(IP_HEADER, uniqueIp())).andExpect(status().isOk()));
        assertThat(artistPreview.get("description").asText()).startsWith("평가 1 · 평균 ★ 4.0");
    }

    @Test
    void 리뷰_둘러보기는_아티스트_종류를_받고_연도_조건이_있으면_아티스트_리뷰를_뺀다() throws Exception {
        Artist artist = artist("둘러보기 가수");
        long reviewId = createReview(artist, aliceToken, "둘러보기 평");

        JsonNode artistOnly = readJson(mockMvc.perform(get("/api/reviews").param("type", "ARTIST")
                .param("order", "latest").param("size", "50")).andExpect(status().isOk()));
        List<Long> ids = new ArrayList<>();
        artistOnly.get("content").forEach(item -> {
            assertThat(item.get("targetType").asText()).isEqualTo("ARTIST");
            ids.add(item.get("id").asLong());
        });
        assertThat(ids).contains(reviewId);

        JsonNode withYear = readJson(mockMvc.perform(get("/api/reviews").param("type", "ARTIST")
                .param("year", "2020")).andExpect(status().isOk()));
        assertThat(withYear.get("totalElements").asLong()).isZero();
    }

    @Test
    void 리뷰_대상은_곡_앨범_아티스트_중_정확히_하나만_가리킨다() {
        Artist artist = artist("제약 가수");
        Song song = song("제약 곡", artist);
        Review both = new Review();
        both.setSong(song);
        both.setArtist(artist);
        both.setUser(alice);
        both.setRating(BigDecimal.valueOf(3));

        assertThatThrownBy(() -> reviewRepository.saveAndFlush(both))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private ResultActions writeReview(Artist artist, String token, String body) throws Exception {
        return authorized(post("/api/artists/{name}/reviews", artist.getName())
                .param("artistId", String.valueOf(artist.getItunesArtistId())), token, body);
    }

    private long createReview(Artist artist, String token, String comment) throws Exception {
        return createReview(artist, token, "4", comment);
    }

    private long createReview(Artist artist, String token, String rating, String comment) throws Exception {
        String body = comment == null ? "{\"rating\":" + rating + "}"
                : "{\"rating\":" + rating + ",\"comment\":\"" + comment + "\"}";
        return readJson(writeReview(artist, token, body).andExpect(status().isCreated())).get("id").asLong();
    }

    private long songReview(Song song, User user, String rating) {
        Review review = new Review();
        review.setSong(song);
        review.setUser(user);
        review.setRating(new BigDecimal(rating));
        return reviewRepository.saveAndFlush(review).getId();
    }

    private List<Long> historyIds(User user, String... params) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/users/{id}/reviews", user.getId());
        for (int i = 0; i < params.length; i += 2) {
            request.param(params[i], params[i + 1]);
        }
        List<Long> ids = new ArrayList<>();
        readJson(mockMvc.perform(request).andExpect(status().isOk())).get("content")
                .forEach(item -> ids.add(item.get("id").asLong()));
        return ids;
    }

    private ResultActions ratings(Artist artist, String token) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/artists/{name}/ratings", artist.getName())
                .param("artistId", String.valueOf(artist.getItunesArtistId()));
        return token == null ? mockMvc.perform(request) : authorized(request, token, null);
    }

    private String tokenOf(String prefix) {
        return jwtUtil.createJwtToken(newUser(prefix).getId());
    }

    private List<Long> reviewIds(Artist artist, String sort, String... params) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/artists/{name}/reviews", artist.getName())
                .param("artistId", String.valueOf(artist.getItunesArtistId()));
        if (sort != null) {
            request.param("sort", sort);
        }
        for (int i = 0; i < params.length; i += 2) {
            request.param(params[i], params[i + 1]);
        }
        List<Long> ids = new ArrayList<>();
        readJson(mockMvc.perform(request).andExpect(status().isOk())).get("content")
                .forEach(item -> ids.add(item.get("id").asLong()));
        return ids;
    }

    private long bucket(JsonNode ratings, String rating) {
        for (JsonNode bucket : ratings.get("distribution")) {
            if (bucket.get("rating").decimalValue().compareTo(new BigDecimal(rating)) == 0) {
                return bucket.get("count").asLong();
            }
        }
        throw new AssertionError("분포에 " + rating + "점 칸이 없음");
    }

    private Artist artist(String name) {
        long itunesArtistId = nextId();
        itunesArtistIds.add(itunesArtistId);
        return artistRepository.saveAndFlush(new Artist(itunesArtistId, name));
    }

    private Song song(String title, Artist artist) {
        Song song = new Song();
        song.setItunesTrackId(nextId());
        song.setTitle(title);
        song.setArtist(artist.getName());
        song.setItunesArtistId(artist.getItunesArtistId());
        song.setCatalogStatus(CatalogStatus.ACTIVE);
        Song saved = songRepository.saveAndFlush(song);
        songIds.add(saved.getId());
        return saved;
    }

    private ItunesResultDto itunesAlbum(long itunesArtistId, String artistName) {
        ItunesResultDto album = new ItunesResultDto();
        album.setArtistId(itunesArtistId);
        album.setArtistName(artistName);
        album.setCollectionId(nextId());
        return album;
    }

    private User newUser(String prefix) {
        User user = userRepository.save(new User(prefix + "-" + nextId() % 100_000, "encoded"));
        userIds.add(user.getId());
        return user;
    }

    private static long nextId() {
        return SEQUENCE.incrementAndGet();
    }

    private static JsonNode reviewIn(JsonNode feedItems, long reviewId) {
        for (JsonNode item : feedItems) {
            if (item.get("review").isObject() && item.get("review").get("id").asLong() == reviewId) {
                return item.get("review");
            }
        }
        throw new AssertionError("활동 목록에 리뷰 " + reviewId + "가 없음");
    }

    private static JsonNode findById(JsonNode items, long id) {
        for (JsonNode item : items) {
            if (item.get("id").asLong() == id) {
                return item;
            }
        }
        throw new AssertionError("목록에 " + id + "가 없음");
    }

    private JsonNode reviewTarget(long reviewId) throws Exception {
        return readJson(mockMvc.perform(get("/api/reviews/{id}", reviewId)).andExpect(status().isOk())).get("target");
    }

    private JsonNode readJson(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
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
