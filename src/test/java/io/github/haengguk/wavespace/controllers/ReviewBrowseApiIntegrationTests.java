package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ReviewService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.RankingFixture;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 다른 테스트 데이터와 섞이지 않도록 이 클래스만 쓰는 발매 연도(1902~1909)로 결과를 격리
@PostgreSqlIntegrationTest
class ReviewBrowseApiIntegrationTests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private ReviewService reviewService;
    @Autowired
    private EntityManagerFactory entityManagerFactory;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ReviewRepository reviewRepository;

    private RankingFixture fixture;

    @BeforeEach
    void setUp() {
        fixture = new RankingFixture(userRepository, songRepository, albumRepository, reviewRepository);
    }

    @AfterEach
    void tearDown() {
        fixture.cleanUp();
    }

    @Test
    void 정렬_여섯_가지는_정해진_기준과_동점_규칙을_따른다() throws Exception {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> users = fixture.users(4);
        Song song = fixture.song("정렬 곡", "가수", 1903, "Rock", CatalogStatus.ACTIVE);
        List<Review> reviews = fixture.rate(song, users, 3.0, 4.5, 4.5, 1.0);
        Review midLiked = commented(reviews.get(0), 5, 0, now.minusDays(3));
        Review mostTalked = commented(reviews.get(1), 5, 2, now.minusDays(1));
        Review old = commented(reviews.get(2), 1, 9, now.minusDays(10));
        Review recentLow = commented(reviews.get(3), 0, 0, now.minusHours(2));

        assertThat(ids("popular", "year=1903")).containsExactly(id(mostTalked), id(midLiked), id(old), id(recentLow));
        assertThat(ids("week", "year=1903")).containsExactly(id(mostTalked), id(midLiked), id(recentLow));
        assertThat(ids("latest", "year=1903")).containsExactly(id(recentLow), id(mostTalked), id(midLiked), id(old));
        assertThat(ids("oldest", "year=1903")).containsExactly(id(old), id(midLiked), id(mostTalked), id(recentLow));
        assertThat(ids("highest", "year=1903")).containsExactly(id(mostTalked), id(old), id(midLiked), id(recentLow));
        assertThat(ids("lowest", "year=1903")).containsExactly(id(recentLow), id(midLiked), id(mostTalked), id(old));
    }

    @Test
    void 정렬을_비우면_인기순이고_좋아요와_댓글이_같으면_최근_리뷰가_위에_온다() throws Exception {
        List<User> users = fixture.users(2);
        Song song = fixture.song("동점 곡", "가수", 1902, "Rock", CatalogStatus.ACTIVE);
        List<Review> reviews = fixture.rate(song, users, 4.0, 4.0);
        LocalDateTime now = LocalDateTime.now(clock);
        Review first = commented(reviews.get(0), 2, 1, now.minusDays(1));
        Review second = commented(reviews.get(1), 2, 1, now.minusDays(1));

        assertThat(ids(null, "year=1902")).containsExactly(id(second), id(first));
    }

    @Test
    void 이번_주는_최근_7일_안에_쓴_리뷰만_남긴다() throws Exception {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> users = fixture.users(2);
        Song song = fixture.song("경계 곡", "가수", 1904, "Rock", CatalogStatus.ACTIVE);
        List<Review> reviews = fixture.rate(song, users, 4.0, 4.0);
        Review inside = commented(reviews.get(0), 0, 0, now.minusDays(7).plusMinutes(1));
        Review outside = commented(reviews.get(1), 9, 0, now.minusDays(7).minusMinutes(1));

        assertThat(ids("week", "year=1904")).containsExactly(id(inside));
        assertThat(ids("popular", "year=1904")).containsExactly(id(outside), id(inside));
    }

    @Test
    void 대상_장르_연도_조건은_함께_걸린다() throws Exception {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> users = fixture.users(1);
        Song rockSong = fixture.song("록 곡", "가수", 1905, "Rock", CatalogStatus.ACTIVE);
        Song popSong = fixture.song("팝 곡", "가수", 1905, "Pop", CatalogStatus.ACTIVE);
        Album jazzAlbum = fixture.album(1905, "Jazz", CatalogStatus.ACTIVE);
        Album rockAlbum = fixture.album(1906, "Hard Rock", CatalogStatus.ACTIVE);
        Review rockSongReview = commented(fixture.rate(rockSong, users, 4.0).get(0), 4, 0, now);
        Review popSongReview = commented(fixture.rate(popSong, users, 4.0).get(0), 3, 0, now);
        Review jazzAlbumReview = commented(fixture.rate(jazzAlbum, users, 4.0).get(0), 2, 0, now);
        Review rockAlbumReview = commented(fixture.rate(rockAlbum, users, 4.0).get(0), 1, 0, now);

        assertThat(ids("popular", "year=1905"))
                .containsExactly(id(rockSongReview), id(popSongReview), id(jazzAlbumReview));
        assertThat(ids("popular", "year=1905&type=SONG")).containsExactly(id(rockSongReview), id(popSongReview));
        assertThat(ids("popular", "year=1905&type=ALBUM")).containsExactly(id(jazzAlbumReview));
        assertThat(ids("popular", "decade=1900&genre=ROCK"))
                .containsExactly(id(rockSongReview), id(rockAlbumReview));
        assertThat(ids("popular", "decade=1900&genre=ROCK&type=ALBUM")).containsExactly(id(rockAlbumReview));
        assertThat(ids("popular", "year=1906&genre=JAZZ")).isEmpty();
    }

    @Test
    void 곡의_발매_연도를_모르면_같은_iTunes_앨범의_연도로_거른다() throws Exception {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> users = fixture.users(1);
        Album album = fixture.album(1907, "Rock", CatalogStatus.ACTIVE);
        Song unknownYear = withCollection(fixture.song("연도 모름", "가수", 0, "Rock", CatalogStatus.ACTIVE), album);
        Song ownYear = withCollection(fixture.song("연도 있음", "가수", 1908, "Rock", CatalogStatus.ACTIVE), album);
        Review unknownYearReview = commented(fixture.rate(unknownYear, users, 4.0).get(0), 2, 0, now);
        Review ownYearReview = commented(fixture.rate(ownYear, users, 4.0).get(0), 1, 0, now);

        assertThat(ids("popular", "year=1907&type=SONG")).containsExactly(id(unknownYearReview));
        assertThat(ids("popular", "year=1908&type=SONG")).containsExactly(id(ownYearReview));
    }

    @Test
    void 별점만_있는_리뷰와_삭제된_리뷰는_빠지고_내려간_대상의_리뷰는_커버만_숨긴다() throws Exception {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> users = fixture.users(4);
        Song song = fixture.song("제외 곡", "가수", 1909, "Rock", CatalogStatus.ACTIVE);
        Album removed = fixture.album(1909, "Rock", CatalogStatus.UNAVAILABLE);
        List<Review> reviews = fixture.rate(song, users, 4.0, 4.0, 4.0);
        Review kept = commented(reviews.get(0), 0, 0, now);
        Review deleted = commented(reviews.get(2), 5, 0, now);
        // 엔티티로 저장하면 SQL로 넣은 본문이 덮이므로 삭제 표시도 SQL로
        jdbcTemplate.update("update reviews set deleted_at = ? where id = ?", now, deleted.getId());
        Review unavailable = commented(fixture.rate(removed, users, 3.0).get(0), 1, 0, now);

        JsonNode page = browse("popular", "year=1909");
        assertThat(idsOf(page)).containsExactly(id(unavailable), id(kept));
        assertThat(page.get("content").get(0).get("albumTitle").asText()).isEqualTo(removed.getTitle());
        assertThat(page.get("content").get(0).get("albumImageUrl").isNull()).isTrue();
    }

    @Test
    void 페이지_크기는_50으로_자르고_전체_개수를_알려준다() throws Exception {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> users = fixture.users(3);
        Song song = fixture.song("페이지 곡", "가수", 1902, "Rock", CatalogStatus.ACTIVE);
        for (Review review : fixture.rate(song, users, 4.0, 3.0, 2.0)) {
            commented(review, 0, 0, now);
        }

        mockMvc.perform(get("/api/reviews?order=latest&year=1902&size=500"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(50))
                .andExpect(jsonPath("$.totalElements").value(3));
        mockMvc.perform(get("/api/reviews?order=latest&year=1902&size=2&page=1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.totalElements").value(3));
    }

    @Test
    void 작성자와_대상은_목록_쿼리_한_번에_읽고_개수는_필요할_때만_센다() {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> users = fixture.users(3);
        for (int index = 0; index < 3; index++) {
            Song song = fixture.song("쿼리 곡 " + index, "가수 " + index, 1906, "Rock", CatalogStatus.ACTIVE);
            Album album = fixture.album(1906, "Rock", CatalogStatus.ACTIVE);
            commented(fixture.rate(song, users.subList(index, index + 1), 4.0).get(0), 0, 0, now);
            commented(fixture.rate(album, users.subList(index, index + 1), 4.0).get(0), 0, 0, now);
        }
        Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);
        try {
            statistics.clear();
            Page<ReviewResponseDto> all = reviewService.browseReviews("latest", null, null, 1906, null, 0, 20, null);
            assertThat(all.getContent()).hasSize(6);
            assertThat(all.getContent()).allSatisfy(review -> assertThat(review.getUsername()).isNotBlank());
            assertThat(statistics.getPrepareStatementCount()).isEqualTo(1);

            statistics.clear();
            Page<ReviewResponseDto> paged = reviewService.browseReviews("latest", null, null, 1906, null, 0, 4,
                    users.get(0).getId());
            assertThat(paged.getTotalElements()).isEqualTo(6);
            // 목록 · 개수 · 좋아요 여부
            assertThat(statistics.getPrepareStatementCount()).isEqualTo(3);
        } finally {
            statistics.setStatisticsEnabled(false);
        }
    }

    @Test
    void 잘못된_조건은_400과_오류_응답_형식으로_거절한다() throws Exception {
        assertBadRequest(get("/api/reviews").param("order", "hot"));
        assertBadRequest(get("/api/reviews").param("order", "POPULAR"));
        assertBadRequest(get("/api/reviews").param("type", "CONCERT"));
        assertBadRequest(get("/api/reviews").param("genre", "UNKNOWN"));
        assertBadRequest(get("/api/reviews").param("year", "2000").param("decade", "2000"));
        assertBadRequest(get("/api/reviews").param("decade", "2005"));
        assertBadRequest(get("/api/reviews").param("year", "1800"));
    }

    @Test
    void 둘러보기_조건이_없으면_기존_정렬_매개변수를_그대로_쓰고_조건이_있으면_무시한다() throws Exception {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> users = fixture.users(2);
        Song song = fixture.song("기존 곡", "가수", 1908, "Rock", CatalogStatus.ACTIVE);
        List<Review> reviews = fixture.rate(song, users, 4.0, 4.0);
        Review liked = commented(reviews.get(0), 3, 0, now.minusDays(2));
        Review recent = commented(reviews.get(1), 0, 0, now.minusDays(1));

        mockMvc.perform(get("/api/reviews?sort=id,desc&size=1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(id(recent)));
        assertThat(idsOf(read(get("/api/reviews?order=popular&year=1908&sort=id,asc"))))
                .containsExactly(id(liked), id(recent));
        assertThat(idsOf(read(get("/api/reviews?type=SONG&year=1908&sort=nothing,desc"))))
                .containsExactly(id(liked), id(recent));
    }

    private List<Long> ids(String order, String query) throws Exception {
        return idsOf(browse(order, query));
    }

    private JsonNode browse(String order, String query) throws Exception {
        String url = "/api/reviews?size=50&" + query + (order == null ? "" : "&order=" + order);
        return read(get(url));
    }

    private JsonNode read(MockHttpServletRequestBuilder request) throws Exception {
        String body = mockMvc.perform(request)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }

    private List<Long> idsOf(JsonNode page) {
        List<Long> ids = new ArrayList<>();
        for (JsonNode node : page.get("content")) {
            ids.add(node.get("id").asLong());
        }
        return ids;
    }

    private long id(Review review) {
        return review.getId();
    }

    // 본문·좋아요·댓글 수·작성 시각은 저장 경로로 정하기 번거로워 SQL로 직접 지정
    private Review commented(Review review, int likeCount, int commentCount, LocalDateTime createdAt) {
        jdbcTemplate.update("""
                update reviews set comment = ?, like_count = ?, comment_count = ?, created_at = ? where id = ?
                """, "리뷰 " + review.getId(), likeCount, commentCount, createdAt, review.getId());
        return review;
    }

    private Song withCollection(Song song, Album album) {
        song.setItunesCollectionId(album.getItunesCollectionId());
        return songRepository.save(song);
    }

    private void assertBadRequest(MockHttpServletRequestBuilder request) throws Exception {
        mockMvc.perform(request)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.message").isString());
    }
}
