package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.ChartEntry;
import io.github.haengguk.wavespace.models.ChartType;
import io.github.haengguk.wavespace.models.RecordType;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ChartEntryRepository;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.PostCommentLikeRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.repositories.PostLikeRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewLikeRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongLikeRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.NotificationRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.AlbumService;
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
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class AlbumApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(1_000);
    private static final String CHART_COUNTRY = "ZZ";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private AlbumService albumService;
    @Autowired
    private FollowService followService;
    @Autowired
    private EntityManagerFactory entityManagerFactory;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private NotificationRepository notificationRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ChartEntryRepository chartEntryRepository;
    @Autowired
    private ActivityRepository activityRepository;
    @Autowired
    private FollowRepository followRepository;
    @Autowired
    private PostRepository postRepository;
    @Autowired
    private PostCommentRepository postCommentRepository;
    @Autowired
    private PostCommentLikeRepository postCommentLikeRepository;
    @Autowired
    private ReviewLikeRepository reviewLikeRepository;
    @Autowired
    private PostLikeRepository postLikeRepository;
    @Autowired
    private SongLikeRepository songLikeRepository;
    @Autowired
    private ListenLaterRepository listenLaterRepository;
    @Autowired
    private ListenRepository listenRepository;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User alice;
    private User bob;
    private String aliceToken;
    private String bobToken;
    private Statistics statistics;

    @BeforeEach
    void setUp() {
        postCommentLikeRepository.deleteAllInBatch();
        reviewLikeRepository.deleteAllInBatch();
        postLikeRepository.deleteAllInBatch();
        songLikeRepository.deleteAllInBatch();
        listenRepository.deleteAllInBatch();
        listenLaterRepository.deleteAllInBatch();
        postCommentRepository.deleteAllInBatch();
        activityRepository.deleteAllInBatch();
        followRepository.deleteAllInBatch();
        reviewRepository.deleteAllInBatch();
        postRepository.deleteAllInBatch();
        albumRepository.deleteAllInBatch();
        songRepository.deleteAllInBatch();
        chartEntryRepository.deleteAll(
                chartEntryRepository.findByCountryAndChartTypeOrderByRankAsc(CHART_COUNTRY, ChartType.ALBUMS));
        notificationRepository.deleteAllInBatch();
        userRepository.deleteAllInBatch();

        ItunesLookupStub.stubAnyTrack(musicSearchService);
        ItunesLookupStub.stubAnyAlbum(musicSearchService);
        alice = newUser("album-alice");
        bob = newUser("album-bob");
        aliceToken = jwtUtil.createJwtToken(alice.getId());
        bobToken = jwtUtil.createJwtToken(bob.getId());

        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);
    }

    @AfterEach
    void tearDown() {
        statistics.setStatisticsEnabled(false);
    }

    @Test
    void 앨범_리뷰를_쓰면_iTunes_정보로_앨범_행을_만들고_통계를_계산한다() throws Exception {
        long cid = nextCollectionId();

        JsonNode created = readJson(authorized(post("/api/albums/" + cid + "/reviews"), aliceToken,
                """
                {"rating":4,"comment":"좋은 앨범"}
                """).andExpect(status().isCreated()));
        authorized(post("/api/albums/" + cid + "/reviews"), bobToken, """
                {"rating":3.5,"comment":"괜찮음"}
                """).andExpect(status().isCreated());

        assertThat(created.get("targetType").asText()).isEqualTo("ALBUM");
        assertThat(created.get("itunesCollectionId").asLong()).isEqualTo(cid);
        assertThat(created.get("albumTitle").asText()).isEqualTo("Test Album " + cid);
        assertThat(created.get("songId").isNull()).isTrue();

        Album album = albumRepository.findByItunesCollectionId(cid).orElseThrow();
        assertThat(albumRepository.count()).isEqualTo(1);
        assertThat(album.getTitle()).isEqualTo("Test Album " + cid);
        assertThat(album.getArtist()).isEqualTo("Test Artist");
        assertThat(album.getReleaseYear()).isEqualTo(2021);
        assertThat(album.getReleaseDate()).isEqualTo(LocalDate.of(2021, 3, 4));
        assertThat(album.getRecordType()).isEqualTo(RecordType.ALBUM);
        assertThat(album.getTrackCount()).isEqualTo(3);
        assertThat(album.getStoreUrl()).isEqualTo("https://music.apple.com/kr/album/test/" + cid);
        assertThat(album.getStoreCountry()).isEqualTo("KR");
        assertThat(album.getReviewCount()).isEqualTo(2);
        // (8 + 7) / 2 / 2 = 3.75 → 소수 첫째 자리 반올림
        assertThat(album.getAverageRating()).isEqualTo(3.8);

        JsonNode ratings = readJson(mockMvc.perform(get("/api/albums/" + cid + "/ratings"))
                .andExpect(status().isOk()));
        assertThat(ratings.get("reviewCount").asLong()).isEqualTo(2);
        assertThat(ratings.get("averageRating").asDouble()).isEqualTo(3.8);
        assertThat(ratings.get("distribution")).hasSize(10);
        assertThat(ratings.get("distribution").get(6).get("count").asLong()).isEqualTo(1);
        assertThat(ratings.get("distribution").get(7).get("count").asLong()).isEqualTo(1);
    }

    @Test
    void 클라이언트가_보낸_제목은_무시하고_iTunes_결과만_저장한다() throws Exception {
        long cid = nextCollectionId();

        authorized(post("/api/albums/" + cid + "/reviews"), aliceToken, """
                {"rating":4,"title":"조작된 제목","imageUrl":"https://evil.example/x.jpg"}
                """).andExpect(status().isCreated());

        Album album = albumRepository.findByItunesCollectionId(cid).orElseThrow();
        assertThat(album.getTitle()).isEqualTo("Test Album " + cid);
        assertThat(album.getImageUrl()).startsWith("https://is1-ssl.mzstatic.com/");
    }

    @Test
    void 앨범_행이_없으면_분포는_전부_0이고_상태는_리뷰_없음이다() throws Exception {
        long cid = nextCollectionId();

        JsonNode ratings = readJson(mockMvc.perform(get("/api/albums/" + cid + "/ratings"))
                .andExpect(status().isOk()));
        assertThat(ratings.get("reviewCount").asLong()).isZero();
        assertThat(ratings.get("distribution")).hasSize(10);
        ratings.get("distribution").forEach(bucket -> assertThat(bucket.get("count").asLong()).isZero());

        JsonNode statusBody = readJson(authorized(get("/api/albums/" + cid + "/status"), aliceToken)
                .andExpect(status().isOk()));
        assertThat(statusBody.get("reviewed").asBoolean()).isFalse();
        assertThat(statusBody.get("myReview").isNull()).isTrue();

        JsonNode reviews = readJson(mockMvc.perform(get("/api/albums/" + cid + "/reviews"))
                .andExpect(status().isOk()));
        assertThat(reviews.get("content")).isEmpty();
        assertThat(albumRepository.count()).isZero();
    }

    @Test
    void 같은_앨범_중복_리뷰는_막고_삭제_후_다시_쓰는_것은_허용한다() throws Exception {
        long cid = nextCollectionId();
        long firstId = createAlbumReview(aliceToken, cid, "4");

        authorized(post("/api/albums/" + cid + "/reviews"), aliceToken, """
                {"rating":5}
                """).andExpect(status().isConflict());
        authorized(delete("/api/reviews/" + firstId), aliceToken).andExpect(status().isNoContent());
        createAlbumReview(aliceToken, cid, "5");

        Album album = albumRepository.findByItunesCollectionId(cid).orElseThrow();
        assertThat(album.getReviewCount()).isEqualTo(1);
        assertThat(album.getAverageRating()).isEqualTo(5.0);
    }

    @Test
    void 기존_리뷰_수정과_삭제_API가_앨범_리뷰를_처리하고_통계를_다시_계산한다() throws Exception {
        long cid = nextCollectionId();
        long aliceReview = createAlbumReview(aliceToken, cid, "4");
        createAlbumReview(bobToken, cid, "2");

        JsonNode updated = readJson(authorized(put("/api/reviews/" + aliceReview), aliceToken, """
                {"rating":5,"comment":"다시 들으니 더 좋음"}
                """).andExpect(status().isOk()));
        assertThat(updated.get("targetType").asText()).isEqualTo("ALBUM");
        assertThat(albumRepository.findByItunesCollectionId(cid).orElseThrow().getAverageRating()).isEqualTo(3.5);

        authorized(put("/api/reviews/" + aliceReview), bobToken, """
                {"rating":1}
                """).andExpect(status().isForbidden());
        authorized(delete("/api/reviews/" + aliceReview), aliceToken).andExpect(status().isNoContent());

        Album album = albumRepository.findByItunesCollectionId(cid).orElseThrow();
        assertThat(album.getReviewCount()).isEqualTo(1);
        assertThat(album.getAverageRating()).isEqualTo(2.0);
    }

    @Test
    void 곡과_앨범을_동시에_가리키거나_둘_다_비어_있는_리뷰는_CHECK로_막힌다() {
        Song song = songRepository.save(song(SEQUENCE.incrementAndGet(), "체크 곡"));
        Album album = albumRepository.save(album(nextCollectionId()));

        Review both = review(alice);
        both.setSong(song);
        both.setAlbum(album);
        Review neither = review(alice);

        assertThatThrownBy(() -> reviewRepository.saveAndFlush(both))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> reviewRepository.saveAndFlush(neither))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void 앨범_리뷰는_홈_사용자_리뷰_최근_활동_피드와_내_평점_통계에_들어가고_곡_통계에는_빠진다() throws Exception {
        long cid = nextCollectionId();
        long songTrackId = nextCollectionId();
        authorized(post("/api/reviews"), aliceToken, """
                {"itunesTrackId":%d,"rating":4,"comment":"곡 리뷰"}
                """.formatted(songTrackId)).andExpect(status().isCreated());
        long albumReviewId = createAlbumReview(aliceToken, cid, "5");
        followService.follow(bob.getId(), alice.getId());

        JsonNode home = readJson(mockMvc.perform(get("/api/reviews").param("size", "100"))
                .andExpect(status().isOk()));
        assertThat(findById(home.get("content"), albumReviewId).get("targetType").asText()).isEqualTo("ALBUM");

        JsonNode userReviews = readJson(mockMvc.perform(get("/api/users/" + alice.getId() + "/reviews"))
                .andExpect(status().isOk()));
        assertThat(findById(userReviews.get("content"), albumReviewId).get("albumTitle").asText())
                .isEqualTo("Test Album " + cid);

        JsonNode myReviews = readJson(authorized(get("/api/users/me/reviews"), aliceToken).andExpect(status().isOk()));
        assertThat(findById(myReviews, albumReviewId)).isNotNull();

        JsonNode activities = readJson(mockMvc.perform(get("/api/users/" + alice.getId() + "/activities"))
                .andExpect(status().isOk()));
        JsonNode activityReview = reviewSummaryById(activities.get("items"), albumReviewId);
        assertThat(activityReview.get("targetType").asText()).isEqualTo("ALBUM");
        assertThat(activityReview.get("song").isNull()).isTrue();
        assertThat(activityReview.get("albumTitle").asText()).isEqualTo("Test Album " + cid);
        assertThat(activityReview.get("itunesCollectionId").asLong()).isEqualTo(cid);

        JsonNode feed = readJson(authorized(get("/api/feed"), bobToken).andExpect(status().isOk()));
        assertThat(reviewSummaryById(feed.get("items"), albumReviewId).get("targetType").asText()).isEqualTo("ALBUM");

        // 사용자 평점 통계는 곡 4점과 앨범 5점을 함께 집계
        JsonNode stats = readJson(mockMvc.perform(get("/api/users/" + alice.getId() + "/rating-stats"))
                .andExpect(status().isOk()));
        assertThat(stats.get("count").asLong()).isEqualTo(2);
        assertThat(stats.get("average").asDouble()).isEqualTo(4.5);

        // 곡 쪽 집계에는 앨범 리뷰가 들어가지 않음

        Song song = songRepository.findByItunesTrackId(songTrackId).orElseThrow();
        assertThat(song.getReviewCount()).isEqualTo(1);
        JsonNode songReviews = readJson(mockMvc.perform(get("/api/songs/" + song.getId() + "/reviews"))
                .andExpect(status().isOk()));
        assertThat(songReviews.get("content")).hasSize(1);
        JsonNode artistStats = readJson(mockMvc.perform(get("/api/artists/Test Artist/stats"))
                .andExpect(status().isOk()));
        assertThat(artistStats.get("reviewCount").asLong()).isEqualTo(1);
    }

    @Test
    void 팔로우_추천의_활동량_순위는_곡_리뷰만_센다() {
        User viewer = newUser("album-viewer");
        User songListener = newUser("album-song-listener");
        User albumListener = newUser("album-album-listener");
        Song song = songRepository.save(song(SEQUENCE.incrementAndGet(), "추천 곡"));
        Review songReview = review(songListener);
        songReview.setSong(song);
        reviewRepository.save(songReview);
        for (int index = 0; index < 2; index++) {
            Review albumReview = review(albumListener);
            albumReview.setAlbum(albumRepository.save(album(nextCollectionId())));
            reviewRepository.save(albumReview);
        }

        List<Long> ranked = userRepository.findSuggestedUserIds(viewer.getId(), List.of("NONE"),
                LocalDateTime.now().minusDays(30), 100);

        // 앨범 리뷰가 두 건이어도 곡 리뷰 한 건보다 위로 올라오지 않음
        assertThat(ranked.indexOf(songListener.getId())).isLessThan(ranked.indexOf(albumListener.getId()));
    }

    @Test
    void 앨범_상세는_수록곡과_저장된_곡의_통계를_보여_주고_존재하지_않으면_404다() throws Exception {
        long cid = nextCollectionId();
        authorized(post("/api/reviews"), aliceToken, """
                {"itunesTrackId":%d,"rating":4.5,"comment":"1번 트랙"}
                """.formatted(cid * 100 + 1)).andExpect(status().isCreated());

        JsonNode detail = readJson(mockMvc.perform(get("/api/albums/" + cid)).andExpect(status().isOk()));

        assertThat(detail.get("albumId").isNull()).isTrue();
        assertThat(detail.get("title").asText()).isEqualTo("Test Album " + cid);
        assertThat(detail.get("releaseDate").asText()).isEqualTo("2021-03-04");
        assertThat(detail.get("recordType").asText()).isEqualTo("ALBUM");
        assertThat(detail.get("reviewCount").asInt()).isZero();
        JsonNode tracks = detail.get("tracks");
        assertThat(tracks).hasSize(3);
        assertThat(tracks.get(0).get("trackNumber").asInt()).isEqualTo(1);
        assertThat(tracks.get(0).get("songId").isNull()).isFalse();
        assertThat(tracks.get(0).get("averageRating").asDouble()).isEqualTo(4.5);
        assertThat(tracks.get(0).get("reviewCount").asInt()).isEqualTo(1);
        assertThat(tracks.get(1).get("songId").isNull()).isTrue();
        assertThat(tracks.get(1).get("reviewCount").asInt()).isZero();
        assertThat(tracks.get(0).get("previewUrl").asText()).endsWith("/" + cid + "/1.m4a");
        assertThat(tracks.get(1).get("previewUrl").isNull()).isTrue();

        long missing = nextCollectionId();
        when(musicSearchService.lookupAlbum(missing)).thenReturn(Optional.empty());
        mockMvc.perform(get("/api/albums/" + missing)).andExpect(status().isNotFound());
    }

    @Test
    void 앨범_행이_있으면_iTunes_장애_중에도_행_정보로_응답하고_수록곡은_비어_있다() throws Exception {
        long cid = nextCollectionId();
        createAlbumReview(aliceToken, cid, "4");
        when(musicSearchService.lookupAlbum(cid))
                .thenThrow(new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, "연결 실패"));

        JsonNode detail = readJson(mockMvc.perform(get("/api/albums/" + cid)).andExpect(status().isOk()));

        assertThat(detail.get("albumId").isNull()).isFalse();
        assertThat(detail.get("reviewCount").asInt()).isEqualTo(1);
        assertThat(detail.get("releaseDate").asText()).isEqualTo("2021-03-04");
        assertThat(detail.get("tracks")).isEmpty();

        long unknown = nextCollectionId();
        when(musicSearchService.lookupAlbum(unknown))
                .thenThrow(new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, "연결 실패"));
        mockMvc.perform(get("/api/albums/" + unknown)).andExpect(status().isServiceUnavailable());
    }

    @Test
    void 발매일을_아직_못_채운_앨범_행은_상세에서_iTunes_발매일로_보충하되_행은_바꾸지_않는다() throws Exception {
        long cid = nextCollectionId();
        createAlbumReview(aliceToken, cid, "4");
        Album stored = albumRepository.findByItunesCollectionId(cid).orElseThrow();
        stored.setReleaseDate(null);
        stored.setRecordType(null);
        albumRepository.saveAndFlush(stored);

        JsonNode detail = readJson(mockMvc.perform(get("/api/albums/" + cid)).andExpect(status().isOk()));

        assertThat(detail.get("albumId").asLong()).isEqualTo(stored.getId());
        assertThat(detail.get("releaseDate").asText()).isEqualTo("2021-03-04");
        assertThat(detail.get("recordType").asText()).isEqualTo("ALBUM");
        assertThat(albumRepository.findByItunesCollectionId(cid).orElseThrow().getReleaseDate()).isNull();
    }

    @Test
    void 앨범_상세의_수록곡_통계는_곡_수와_무관하게_IN_쿼리_한_번으로_붙인다() {
        long smallId = nextCollectionId();
        long largeId = nextCollectionId();
        songRepository.save(song(smallId * 100 + 1, "작은 앨범 1번"));
        when(musicSearchService.lookupAlbum(largeId)).thenReturn(Optional.of(ItunesLookupStub.album(largeId, 12)));
        for (int number = 1; number <= 6; number++) {
            songRepository.save(song(largeId * 100 + number, "큰 앨범 " + number + "번"));
        }

        // 앨범 행 조회 1회 + 저장된 곡 IN 조회 1회
        assertThat(countQueries(() -> albumService.getAlbum(smallId))).isEqualTo(2);
        assertThat(countQueries(() -> albumService.getAlbum(largeId))).isEqualTo(2);
    }

    @Test
    void 앨범_리뷰_목록은_추천순과_최신순을_지원하고_잘못된_정렬은_400이다() throws Exception {
        long cid = nextCollectionId();
        long first = createAlbumReview(aliceToken, cid, "4");
        long second = createAlbumReview(bobToken, cid, "3");
        authorized(post("/api/reviews/" + first + "/like"), bobToken).andExpect(status().isOk());

        JsonNode byLikes = readJson(mockMvc.perform(get("/api/albums/" + cid + "/reviews")
                .param("sort", "likeCount,desc")).andExpect(status().isOk()));
        JsonNode latest = readJson(mockMvc.perform(get("/api/albums/" + cid + "/reviews")
                .param("sort", "createdAt")).andExpect(status().isOk()));

        assertThat(byLikes.get("content").get(0).get("id").asLong()).isEqualTo(first);
        assertThat(latest.get("content").get(0).get("id").asLong()).isEqualTo(second);
        mockMvc.perform(get("/api/albums/" + cid + "/reviews").param("sort", "rating"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 앨범_리뷰_목록은_별점으로_거르고_잘못된_별점은_400이다() throws Exception {
        long cid = nextCollectionId();
        String carolToken = jwtUtil.createJwtToken(newUser("album-carol").getId());
        long aliceFour = createAlbumReview(aliceToken, cid, "4");
        createAlbumReview(bobToken, cid, "3.5");
        long carolFour = createAlbumReview(carolToken, cid, "4");

        JsonNode firstPage = readJson(mockMvc.perform(get("/api/albums/" + cid + "/reviews")
                .param("rating", "4").param("size", "1")).andExpect(status().isOk()));
        JsonNode secondPage = readJson(mockMvc.perform(get("/api/albums/" + cid + "/reviews")
                .param("rating", "4.0").param("size", "1").param("page", "1")).andExpect(status().isOk()));
        JsonNode halfStars = readJson(mockMvc.perform(get("/api/albums/" + cid + "/reviews")
                .param("rating", "3.5")).andExpect(status().isOk()));
        JsonNode none = readJson(mockMvc.perform(get("/api/albums/" + cid + "/reviews")
                .param("rating", "1")).andExpect(status().isOk()));

        assertThat(firstPage.get("content")).hasSize(1);
        assertThat(firstPage.get("content").get(0).get("id").asLong()).isEqualTo(carolFour);
        assertThat(firstPage.get("totalElements").asLong()).isEqualTo(2);
        assertThat(firstPage.get("last").asBoolean()).isFalse();
        assertThat(secondPage.get("content").get(0).get("id").asLong()).isEqualTo(aliceFour);
        assertThat(secondPage.get("last").asBoolean()).isTrue();
        assertThat(halfStars.get("content")).hasSize(1);
        assertThat(halfStars.get("content").get(0).get("rating").decimalValue()).isEqualByComparingTo("3.5");
        assertThat(none.get("content")).isEmpty();
        mockMvc.perform(get("/api/albums/" + cid + "/reviews").param("rating", "4.25"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/albums/" + cid + "/reviews").param("rating", "6"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 내_평가_상태는_로그인해야_조회할_수_있다() throws Exception {
        long cid = nextCollectionId();
        long reviewId = createAlbumReview(aliceToken, cid, "4");

        mockMvc.perform(get("/api/albums/" + cid + "/status")).andExpect(status().isUnauthorized());
        JsonNode mine = readJson(authorized(get("/api/albums/" + cid + "/status"), aliceToken)
                .andExpect(status().isOk()));
        JsonNode others = readJson(authorized(get("/api/albums/" + cid + "/status"), bobToken)
                .andExpect(status().isOk()));

        assertThat(mine.get("reviewed").asBoolean()).isTrue();
        assertThat(mine.get("myReview").get("id").asLong()).isEqualTo(reviewId);
        assertThat(others.get("reviewed").asBoolean()).isFalse();
    }

    @Test
    void 별점은_반_단위만_받고_로그인_없이는_작성할_수_없다() throws Exception {
        long cid = nextCollectionId();

        authorized(post("/api/albums/" + cid + "/reviews"), aliceToken, "{\"rating\":3.3}")
                .andExpect(status().isBadRequest());
        authorized(post("/api/albums/" + cid + "/reviews"), aliceToken, "{\"comment\":\"별점 없음\"}")
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/albums/" + cid + "/reviews").contentType(MediaType.APPLICATION_JSON)
                .content("{\"rating\":4}")).andExpect(status().isUnauthorized());

        assertThat(albumRepository.count()).isZero();
    }

    @Test
    void iTunes에_없는_앨범에는_리뷰를_쓸_수_없다() throws Exception {
        long cid = nextCollectionId();
        when(musicSearchService.lookupAlbum(cid)).thenReturn(Optional.empty());

        authorized(post("/api/albums/" + cid + "/reviews"), aliceToken, "{\"rating\":4}")
                .andExpect(status().isBadRequest());

        assertThat(albumRepository.count()).isZero();
        assertThat(reviewRepository.count()).isZero();
    }

    @Test
    void 같은_새_앨범에_동시에_리뷰를_써도_앨범은_하나만_생성된다() throws Exception {
        long cid = nextCollectionId();
        List<User> users = new ArrayList<>();
        for (int index = 0; index < 6; index++) {
            users.add(newUser("album-concurrent"));
        }
        // 조회가 느려도 모든 요청이 앨범이 없는 상태에서 동시에 생성을 시도하게 함
        when(musicSearchService.lookupAlbum(anyLong())).thenAnswer(invocation -> {
            Thread.sleep(300);
            return Optional.of(ItunesLookupStub.album(invocation.getArgument(0), 3));
        });

        List<Callable<Object>> actions = new ArrayList<>();
        for (User user : users) {
            String token = jwtUtil.createJwtToken(user.getId());
            actions.add(() -> authorized(post("/api/albums/" + cid + "/reviews"), token, "{\"rating\":4}")
                    .andExpect(status().isCreated()));
        }

        assertThat(runConcurrently(actions)).isEmpty();

        assertThat(albumRepository.count()).isEqualTo(1);
        assertThat(albumRepository.findByItunesCollectionId(cid).orElseThrow().getReviewCount()).isEqualTo(6);
    }

    @Test
    void 인기_앨범은_차트_순서로_나오고_저장된_앨범의_통계가_붙는다() throws Exception {
        long reviewedCid = nextCollectionId();
        long plainCid = nextCollectionId();
        createAlbumReview(aliceToken, reviewedCid, "4.5");
        chartEntryRepository.save(chartEntry(1, plainCid, "차트 1위"));
        chartEntryRepository.save(chartEntry(2, reviewedCid, "차트 2위"));

        JsonNode popular = readJson(mockMvc.perform(get("/api/albums/popular")
                .param("country", "zz").param("limit", "12")).andExpect(status().isOk()));

        assertThat(popular).hasSize(2);
        assertThat(popular.get(0).get("itunesCollectionId").asLong()).isEqualTo(plainCid);
        assertThat(popular.get(0).get("albumId").isNull()).isTrue();
        assertThat(popular.get(0).get("reviewCount").asInt()).isZero();
        assertThat(popular.get(1).get("itunesCollectionId").asLong()).isEqualTo(reviewedCid);
        assertThat(popular.get(1).get("albumId").isNull()).isFalse();
        assertThat(popular.get(1).get("reviewCount").asInt()).isEqualTo(1);
        assertThat(popular.get(1).get("averageRating").asDouble()).isEqualTo(4.5);
        mockMvc.perform(get("/api/albums/popular").param("country", "KOR")).andExpect(status().isBadRequest());
    }

    private long createAlbumReview(String token, long cid, String rating) throws Exception {
        JsonNode body = readJson(authorized(post("/api/albums/" + cid + "/reviews"), token,
                "{\"rating\":" + rating + ",\"comment\":\"앨범 감상\"}").andExpect(status().isCreated()));
        return body.get("id").asLong();
    }

    private JsonNode findById(JsonNode reviews, long id) {
        for (JsonNode review : reviews) {
            if (review.get("id").asLong() == id) {
                return review;
            }
        }
        throw new AssertionError("리뷰 " + id + "가 목록에 없음");
    }

    private JsonNode reviewSummaryById(JsonNode items, long reviewId) {
        for (JsonNode item : items) {
            JsonNode review = item.get("review");
            if (!review.isNull() && review.get("id").asLong() == reviewId) {
                return review;
            }
        }
        throw new AssertionError("리뷰 " + reviewId + "가 활동 목록에 없음");
    }

    private long countQueries(Runnable action) {
        statistics.clear();
        action.run();
        return statistics.getPrepareStatementCount();
    }

    private long nextCollectionId() {
        return SEQUENCE.incrementAndGet();
    }

    private Song song(long trackId, String title) {
        Song song = new Song();
        song.setItunesTrackId(trackId);
        song.setTitle(title);
        song.setArtist("Test Artist");
        return song;
    }

    private Album album(long cid) {
        Album album = new Album();
        album.setItunesCollectionId(cid);
        album.setTitle("저장된 앨범 " + cid);
        album.setArtist("Test Artist");
        return album;
    }

    private Review review(User user) {
        Review review = new Review();
        review.setUser(user);
        review.setRating(BigDecimal.valueOf(4));
        review.setComment("리뷰");
        return review;
    }

    private ChartEntry chartEntry(int rank, long cid, String title) {
        ChartEntry entry = new ChartEntry();
        entry.setCountry(CHART_COUNTRY);
        entry.setChartType(ChartType.ALBUMS);
        entry.setRank(rank);
        entry.setItunesCollectionId(cid);
        entry.setTitle(title);
        entry.setArtistName("Test Artist");
        entry.setImageUrl("https://is1-ssl.mzstatic.com/image/thumb/chart/100x100bb.jpg");
        entry.setFetchedAt(LocalDateTime.now());
        return entry;
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private JsonNode readJson(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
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

    private List<Throwable> runConcurrently(List<Callable<Object>> actions) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(actions.size());
        CountDownLatch ready = new CountDownLatch(actions.size());
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Object>> futures = new ArrayList<>();
        List<Throwable> failures = new ArrayList<>();

        try {
            for (Callable<Object> action : actions) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    return action.call();
                }));
            }

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            for (Future<Object> future : futures) {
                try {
                    future.get(30, TimeUnit.SECONDS);
                } catch (ExecutionException e) {
                    failures.add(e.getCause());
                }
            }
        } finally {
            executor.shutdownNow();
            executor.awaitTermination(5, TimeUnit.SECONDS);
        }
        return failures;
    }
}
