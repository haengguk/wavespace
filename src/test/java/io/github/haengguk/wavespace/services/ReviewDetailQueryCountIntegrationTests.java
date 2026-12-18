package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ReviewCommentRequestDto;
import io.github.haengguk.wavespace.dto.ReviewRequestDto;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

// 댓글 수와 작성자 수가 늘어도 상세·댓글 목록의 쿼리 수가 같아야 하는 N+1 방지 확인
@PostgreSqlIntegrationTest
class ReviewDetailQueryCountIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());
    private static final int PAGE_SIZE = 5;

    @Autowired
    private EntityManagerFactory entityManagerFactory;
    @Autowired
    private ReviewService reviewService;
    @Autowired
    private ReviewCommentService reviewCommentService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private Statistics statistics;
    private User author;
    private User viewer;
    private long reviewId;

    @BeforeEach
    void setUp() {
        clearData();
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);
        author = newUser("rq-author");
        viewer = newUser("rq-viewer");
        ReviewRequestDto request = new ReviewRequestDto();
        request.setItunesTrackId(SEQUENCE.incrementAndGet());
        request.setRating(new BigDecimal("4"));
        request.setComment("감상");
        reviewId = reviewService.addReview(request, author.getId()).getId();
    }

    @AfterEach
    void tearDown() {
        statistics.setStatisticsEnabled(false);
        clearData();
    }

    @Test
    void 리뷰_상세는_댓글_수와_무관하게_쿼리_수가_일정하다() {
        addComments(2);
        long fewer = countQueries(() -> reviewService.getReviewDetail(reviewId, viewer.getId()));

        addComments(15);
        long more = countQueries(() -> reviewService.getReviewDetail(reviewId, viewer.getId()));

        // 리뷰와 작성자·곡 조회 한 번, 좋아요 여부 한 번, 작성자 팔로우 여부 한 번
        assertThat(fewer).isEqualTo(3);
        assertThat(more).isEqualTo(fewer);
        // 본인 리뷰는 팔로우 여부를, 비로그인은 좋아요 여부까지 묻지 않음
        assertThat(countQueries(() -> reviewService.getReviewDetail(reviewId, author.getId()))).isEqualTo(2);
        assertThat(countQueries(() -> reviewService.getReviewDetail(reviewId, null))).isEqualTo(1);
    }

    @Test
    void 댓글_목록은_작성자_수와_무관하게_쿼리_수가_일정하다() {
        // 첫 페이지가 가득 차야 count 쿼리까지 실행되므로 페이지 크기보다 많은 댓글로 비교
        addComments(PAGE_SIZE + 1);
        long fewer = countQueries(this::readFirstPage);

        addComments(15);
        long more = countQueries(this::readFirstPage);

        // 리뷰 존재 확인, 페이지 본문(작성자 포함), count
        assertThat(fewer).isEqualTo(3);
        assertThat(more).isEqualTo(fewer);
    }

    private void readFirstPage() {
        reviewCommentService.getComments(reviewId,
                PageRequest.of(0, PAGE_SIZE, Sort.by("createdAt", "id")))
                .getContent()
                .forEach(comment -> comment.username());
    }

    private void addComments(int count) {
        for (int index = 0; index < count; index++) {
            reviewCommentService.addComment(reviewId, new ReviewCommentRequestDto("댓글 " + index),
                    newUser("rq-commenter").getId());
        }
    }

    private long countQueries(Runnable action) {
        statistics.clear();
        action.run();
        return statistics.getPrepareStatementCount();
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private void clearData() {
        jdbcTemplate.update("delete from notifications");
        jdbcTemplate.update("delete from review_comments");
    }
}
