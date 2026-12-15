package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ReviewBrowseRepository;
import io.github.haengguk.wavespace.repositories.ReviewBrowseRepository.ReviewBrowseFilter;
import io.github.haengguk.wavespace.repositories.ReviewBrowseRepository.TrendingWindow;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.RankingFixture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 저장소 검사는 기준 시각을 먼 미래(2030년)로 고정해 다른 테스트의 반응과 섞이지 않게 함.
// 대상은 이 클래스만 쓰는 발매 연도(1945~1951)로 격리
@PostgreSqlIntegrationTest
class ReviewTrendingIntegrationTests {

    private static final LocalDateTime NOW = LocalDateTime.of(2030, 1, 10, 12, 0);
    private static final TrendingWindow WINDOW = new TrendingWindow(NOW, NOW.minusDays(7), 2);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private ReviewBrowseRepository reviewBrowseRepository;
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
    private final List<Long> reviewIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        fixture = new RankingFixture(userRepository, songRepository, albumRepository, reviewRepository);
    }

    @AfterEach
    void tearDown() {
        for (Long reviewId : reviewIds) {
            jdbcTemplate.update("DELETE FROM review_likes WHERE review_id = ?", reviewId);
            jdbcTemplate.update("DELETE FROM review_comments WHERE review_id = ?", reviewId);
        }
        reviewIds.clear();
        fixture.cleanUp();
    }

    @Test
    void 최근에_몰린_반응이_오래전_같은_수의_반응보다_위에_온다() {
        List<User> fans = fixture.users(5);
        List<Review> reviews = written(song(1945), 4);
        Review fresh = reviews.get(0);
        Review commentedYesterday = reviews.get(1);
        Review fiveDaysAgo = reviews.get(2);
        Review outsideWindow = reviews.get(3);

        // 오늘 좋아요 2개: 약 1.97
        like(fresh, fans.get(0), NOW.minusHours(1));
        like(fresh, fans.get(1), NOW.minusHours(2));
        // 어제 댓글 단 사람 1명(2 × 0.71) + 6일 전 좋아요(0.125): 약 1.54
        comment(commentedYesterday, fans.get(0), NOW.minusDays(1), false);
        like(commentedYesterday, fans.get(1), NOW.minusDays(6));
        // 5일 전 좋아요 3개: 3 × 0.18 = 약 0.53
        like(fiveDaysAgo, fans.get(0), NOW.minusDays(5));
        like(fiveDaysAgo, fans.get(1), NOW.minusDays(5));
        like(fiveDaysAgo, fans.get(2), NOW.minusDays(5));
        // 창 밖 좋아요는 세지 않아 창 안 반응 1개로 최소 기준 미달
        like(outsideWindow, fans.get(0), NOW.minusDays(8));
        like(outsideWindow, fans.get(1), NOW.minusDays(9));
        like(outsideWindow, fans.get(2), NOW.minusDays(10));
        like(outsideWindow, fans.get(3), NOW.minusMinutes(5));

        assertThat(trendingIds(filter(1945))).containsExactly(id(fresh), id(commentedYesterday), id(fiveDaysAgo));
    }

    @Test
    void 본인_반응_삭제_댓글_시각_모르는_좋아요는_세지_않고_댓글은_사람마다_한_번() {
        List<User> fans = fixture.users(5);
        Song song = song(1946);
        List<Review> reviews = written(song, 4);
        Review ownReactions = reviews.get(0);
        Review deletedComment = reviews.get(1);
        Review unknownTime = reviews.get(2);
        Review chatty = reviews.get(3);

        like(ownReactions, ownReactions.getUser(), NOW.minusHours(1));
        comment(ownReactions, ownReactions.getUser(), NOW.minusHours(1), false);
        like(ownReactions, fans.get(0), NOW.minusHours(1));

        comment(deletedComment, fans.get(0), NOW.minusHours(1), true);
        like(deletedComment, fans.get(1), NOW.minusHours(1));

        like(unknownTime, fans.get(0), null);
        like(unknownTime, fans.get(1), NOW.minusHours(1));

        // 같은 사람의 댓글 세 개는 2점 한 번: 1 + 2 = 약 3
        comment(chatty, fans.get(0), NOW.minusMinutes(30), false);
        comment(chatty, fans.get(0), NOW.minusMinutes(20), false);
        comment(chatty, fans.get(0), NOW.minusMinutes(10), false);
        like(chatty, fans.get(1), NOW.minusMinutes(10));
        // 좋아요 4개(약 4)가 댓글 세 번 받은 리뷰보다 위
        Review liked = written(song, 1).get(0);
        for (int index = 0; index < 4; index++) {
            like(liked, fans.get(index), NOW.minusMinutes(10));
        }

        assertThat(trendingIds(filter(1946))).containsExactly(id(liked), id(chatty));
    }

    @Test
    void 쓴_지_오래된_리뷰도_오르고_삭제_리뷰와_글_없는_리뷰는_빠지고_제목만_있으면_남는다() {
        List<User> fans = fixture.users(2);
        List<Review> reviews = written(song(1947), 5);
        Review old = reviews.get(0);
        Review deleted = reviews.get(1);
        Review ratingOnly = reviews.get(2);
        Review headlineOnly = reviews.get(3);
        Review blank = reviews.get(4);
        jdbcTemplate.update("UPDATE reviews SET created_at = ? WHERE id = ?", NOW.minusYears(3), old.getId());
        fixture.markDeleted(deleted);
        jdbcTemplate.update("UPDATE reviews SET comment = NULL WHERE id = ?", ratingOnly.getId());
        jdbcTemplate.update("UPDATE reviews SET headline = '한 줄 평', comment = NULL WHERE id = ?",
                headlineOnly.getId());
        jdbcTemplate.update("UPDATE reviews SET headline = '  ', comment = '  ' WHERE id = ?", blank.getId());
        for (Review review : reviews) {
            like(review, fans.get(0), NOW.minusHours(1));
            like(review, fans.get(1), NOW.minusHours(2));
        }

        // 점수와 마지막 반응 시각이 같아 id 역순
        assertThat(trendingIds(filter(1947))).containsExactly(id(headlineOnly), id(old));
    }

    @Test
    void 대상_장르_연도_조건이_함께_걸린다() {
        List<User> fans = fixture.users(2);
        Song rockSong = fixture.song("록 곡", "가수", 1948, "Rock", CatalogStatus.ACTIVE);
        Song popSong = fixture.song("팝 곡", "가수", 1948, "Pop", CatalogStatus.ACTIVE);
        Album rockAlbum = fixture.album(1948, "Rock", CatalogStatus.ACTIVE);
        Album otherYear = fixture.album(1949, "Rock", CatalogStatus.ACTIVE);
        Review rockSongReview = written(rockSong, 1).get(0);
        Review popSongReview = written(popSong, 1).get(0);
        Review rockAlbumReview = written(rockAlbum);
        Review otherYearReview = written(otherYear);
        // 반응이 최근일수록 위: 록 앨범 > 다른 해 앨범 > 팝 곡 > 록 곡
        reactTwice(rockSongReview, fans, NOW.minusDays(2));
        reactTwice(popSongReview, fans, NOW.minusDays(1));
        reactTwice(rockAlbumReview, fans, NOW.minusHours(1));
        reactTwice(otherYearReview, fans, NOW.minusHours(3));

        assertThat(trendingIds(filter(1948)))
                .containsExactly(id(rockAlbumReview), id(popSongReview), id(rockSongReview));
        assertThat(trendingIds(new ReviewBrowseFilter(ReviewSubjectType.SONG, List.of(), 1948, 1948, null)))
                .containsExactly(id(popSongReview), id(rockSongReview));
        assertThat(trendingIds(new ReviewBrowseFilter(null, List.of("rock"), 1948, 1949, null)))
                .containsExactly(id(rockAlbumReview), id(otherYearReview), id(rockSongReview));
        assertThat(trendingIds(new ReviewBrowseFilter(ReviewSubjectType.ARTIST, List.of(), 1948, 1949, null)))
                .isEmpty();
    }

    @Test
    void 동점은_마지막_반응_시각_다음_id로_가르고_페이지와_전체_수가_맞는다() {
        List<User> fans = fixture.users(2);
        List<Review> reviews = written(song(1950), 3);
        Review first = reviews.get(0);
        Review second = reviews.get(1);
        Review third = reviews.get(2);
        // 셋 다 1.25점. first는 지금 좋아요(1) + 4일 전 좋아요(0.25),
        // second·third는 2일 전 댓글(2 × 0.5) + 4일 전 좋아요(0.25)라 마지막 반응이 더 이름
        like(first, fans.get(0), NOW);
        like(first, fans.get(1), NOW.minusDays(4));
        for (Review review : List.of(second, third)) {
            comment(review, fans.get(0), NOW.minusDays(2), false);
            like(review, fans.get(1), NOW.minusDays(4));
        }

        assertThat(trendingIds(filter(1950))).containsExactly(id(first), id(third), id(second));

        Page<Review> firstPage = reviewBrowseRepository.browseTrending(filter(1950), WINDOW, PageRequest.of(0, 2));
        Page<Review> secondPage = reviewBrowseRepository.browseTrending(filter(1950), WINDOW, PageRequest.of(1, 2));
        assertThat(firstPage.getTotalElements()).isEqualTo(3);
        assertThat(firstPage.getContent()).extracting(Review::getId).containsExactly(id(first), id(third));
        assertThat(secondPage.getContent()).extracting(Review::getId).containsExactly(id(second));
        // 작성자·대상을 함께 읽어 응답 변환에 추가 조회가 필요 없음
        assertThat(firstPage.getContent().get(0).getUser().getUsername()).isNotBlank();
        assertThat(firstPage.getContent().get(0).getSong().getTitle()).isNotBlank();
    }

    @Test
    void API는_order_trending으로_서비스_시계_기준_7일_반응을_본다() throws Exception {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> fans = fixture.users(3);
        List<Review> reviews = written(song(1951), 3);
        Review recent = reviews.get(0);
        Review older = reviews.get(1);
        Review stale = reviews.get(2);
        reactTwice(recent, fans, now.minusHours(1));
        reactTwice(older, fans, now.minusDays(3));
        reactTwice(stale, fans, now.minusDays(8));

        String body = mockMvc.perform(get("/api/reviews?order=trending&year=1951&size=50"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode page = objectMapper.readTree(body);
        List<Long> ids = new ArrayList<>();
        page.get("content").forEach(node -> ids.add(node.get("id").asLong()));

        assertThat(ids).containsExactly(id(recent), id(older));
        assertThat(page.get("totalElements").asLong()).isEqualTo(2);
    }

    private List<Long> trendingIds(ReviewBrowseFilter filter) {
        return reviewBrowseRepository.browseTrending(filter, WINDOW, PageRequest.of(0, 50)).getContent().stream()
                .map(Review::getId)
                .toList();
    }

    private ReviewBrowseFilter filter(int year) {
        return new ReviewBrowseFilter(null, List.of(), year, year, null);
    }

    private Song song(int year) {
        return fixture.song("뜨는 곡 " + year, "가수", year, "Rock", CatalogStatus.ACTIVE);
    }

    // 리뷰마다 다른 작성자. 본문은 SQL로 채움
    private List<Review> written(Song song, int count) {
        double[] ratings = new double[count];
        Arrays.fill(ratings, 4.0);
        List<Review> reviews = fixture.rate(song, fixture.users(count), ratings);
        reviews.forEach(this::withComment);
        return reviews;
    }

    private Review written(Album album) {
        Review review = fixture.rate(album, fixture.users(1), 4.0).get(0);
        withComment(review);
        return review;
    }

    private void withComment(Review review) {
        jdbcTemplate.update("UPDATE reviews SET comment = ? WHERE id = ?", "리뷰 " + review.getId(), review.getId());
        reviewIds.add(review.getId());
    }

    private void reactTwice(Review review, List<User> fans, LocalDateTime at) {
        like(review, fans.get(0), at);
        like(review, fans.get(1), at);
    }

    private void like(Review review, User user, LocalDateTime at) {
        jdbcTemplate.update("INSERT INTO review_likes (user_id, review_id, created_at) VALUES (?, ?, ?)",
                user.getId(), review.getId(), at);
    }

    private void comment(Review review, User user, LocalDateTime at, boolean deleted) {
        jdbcTemplate.update("""
                INSERT INTO review_comments (review_id, user_id, comment, created_at, deleted_at)
                VALUES (?, ?, '댓글', ?, ?)
                """, review.getId(), user.getId(), at, deleted ? at : null);
    }

    private long id(Review review) {
        return review.getId();
    }
}
