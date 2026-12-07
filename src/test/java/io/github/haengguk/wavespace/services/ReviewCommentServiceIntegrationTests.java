package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ReviewCommentRequestDto;
import io.github.haengguk.wavespace.dto.ReviewCommentResponseDto;
import io.github.haengguk.wavespace.dto.ReviewRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.ReviewComment;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ReviewCommentRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@PostgreSqlIntegrationTest
class ReviewCommentServiceIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private ReviewService reviewService;
    @Autowired
    private ReviewCommentService reviewCommentService;
    @Autowired
    private NotificationInboxService notificationInboxService;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ReviewCommentRepository reviewCommentRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User author;
    private User fan;
    private User other;
    private long reviewId;

    @BeforeEach
    void setUp() {
        clearData();
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        author = newUser("rc-author");
        fan = newUser("rc-fan");
        other = newUser("rc-other");
        reviewId = createReview(author);
    }

    // 다른 테스트의 리뷰·사용자 일괄 삭제가 FK에 막히지 않도록 댓글과 알림 정리
    @AfterEach
    void tearDown() {
        clearData();
    }

    @Test
    void 댓글을_달면_댓글_수가_오르고_리뷰_작성자에게_알림이_생긴다() {
        ReviewCommentResponseDto saved = reviewCommentService.addComment(reviewId, request("  좋은 감상이네요  "),
                fan.getId());

        assertThat(saved.content()).isEqualTo("좋은 감상이네요");
        assertThat(saved.userId()).isEqualTo(fan.getId());
        assertThat(commentCountOf(reviewId)).isEqualTo(1);
        assertThat(notifications("recipient_id = " + author.getId() + " and actor_id = " + fan.getId()
                + " and type = 'REVIEW_COMMENT' and target_id = " + reviewId
                + " and comment_id = " + saved.id())).isEqualTo(1);
    }

    @Test
    void 자기_리뷰에_단_댓글은_알림을_만들지_않는다() {
        reviewCommentService.addComment(reviewId, request("작성자 본인 댓글"), author.getId());

        assertThat(commentCountOf(reviewId)).isEqualTo(1);
        assertThat(notifications("type = 'REVIEW_COMMENT'")).isZero();
    }

    @Test
    void 댓글을_삭제하면_삭제_표시와_카운터_감소와_그_댓글의_알림_삭제가_함께_반영된다() {
        long commentId = reviewCommentService.addComment(reviewId, request("지울 댓글"), fan.getId()).id();
        long keptId = reviewCommentService.addComment(reviewId, request("남길 댓글"), other.getId()).id();
        // 댓글 id는 유형마다 다른 테이블을 가리키므로 같은 번호의 리스트 댓글 알림은 지워지면 안 됨
        jdbcTemplate.update("insert into notifications (recipient_id, actor_id, type, target_id, comment_id, "
                + "created_at) values (?, ?, 'LIST_COMMENT', 1, ?, now())", author.getId(), fan.getId(), commentId);

        reviewCommentService.deleteComment(reviewId, commentId, fan.getId());

        ReviewComment stored = reviewCommentRepository.findById(commentId).orElseThrow();
        assertThat(stored.getDeletedAt()).isNotNull();
        assertThat(commentCountOf(reviewId)).isEqualTo(1);
        assertThat(notifications("type = 'REVIEW_COMMENT' and comment_id = " + commentId)).isZero();
        assertThat(notifications("type = 'REVIEW_COMMENT' and comment_id = " + keptId)).isEqualTo(1);
        assertThat(notifications("type = 'LIST_COMMENT' and comment_id = " + commentId)).isEqualTo(1);
        assertThat(reviewCommentService.getComments(reviewId, PageRequest.of(0, 20)).getContent())
                .extracting(ReviewCommentResponseDto::id).containsExactly(keptId);
    }

    @Test
    void 이미_삭제한_댓글을_다시_삭제하면_404이고_카운터를_두_번_줄이지_않는다() {
        long commentId = reviewCommentService.addComment(reviewId, request("댓글"), fan.getId()).id();
        reviewCommentService.addComment(reviewId, request("다른 댓글"), other.getId());

        reviewCommentService.deleteComment(reviewId, commentId, fan.getId());

        assertThatThrownBy(() -> reviewCommentService.deleteComment(reviewId, commentId, fan.getId()))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.NOT_FOUND));
        assertThat(commentCountOf(reviewId)).isEqualTo(1);
    }

    @Test
    void 작성자가_아니면_댓글을_수정하거나_삭제할_수_없다() {
        long commentId = reviewCommentService.addComment(reviewId, request("내 댓글"), fan.getId()).id();

        assertForbidden(() -> reviewCommentService.updateComment(reviewId, commentId, request("남이 고침"), other.getId()));
        assertForbidden(() -> reviewCommentService.deleteComment(reviewId, commentId, other.getId()));
        // 리뷰 작성자도 남의 댓글은 지울 수 없음
        assertForbidden(() -> reviewCommentService.deleteComment(reviewId, commentId, author.getId()));

        ReviewComment stored = reviewCommentRepository.findById(commentId).orElseThrow();
        assertThat(stored.getComment()).isEqualTo("내 댓글");
        assertThat(stored.getDeletedAt()).isNull();
        assertThat(commentCountOf(reviewId)).isEqualTo(1);

        ReviewCommentResponseDto updated = reviewCommentService.updateComment(reviewId, commentId, request(" 고친 댓글 "),
                fan.getId());
        assertThat(updated.content()).isEqualTo("고친 댓글");
    }

    @Test
    void 다른_리뷰의_댓글_번호로는_수정하거나_삭제할_수_없다() {
        long otherReviewId = createReview(other);
        long commentId = reviewCommentService.addComment(reviewId, request("댓글"), fan.getId()).id();

        assertThatThrownBy(() -> reviewCommentService.updateComment(otherReviewId, commentId, request("x"), fan.getId()))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.BAD_REQUEST));
        assertThatThrownBy(() -> reviewCommentService.deleteComment(otherReviewId, commentId, fan.getId()))
                .isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.BAD_REQUEST));
        assertThat(commentCountOf(reviewId)).isEqualTo(1);
        assertThat(commentCountOf(otherReviewId)).isZero();
    }

    @Test
    void 삭제된_리뷰나_없는_리뷰에는_댓글을_조회하거나_쓰거나_고치거나_지울_수_없다() {
        long commentId = reviewCommentService.addComment(reviewId, request("삭제 전 댓글"), fan.getId()).id();
        reviewService.deleteReview(reviewId, author.getId());

        assertNotFound(() -> reviewCommentService.getComments(reviewId, PageRequest.of(0, 20)));
        assertNotFound(() -> reviewCommentService.addComment(reviewId, request("새 댓글"), fan.getId()));
        assertNotFound(() -> reviewCommentService.updateComment(reviewId, commentId, request("고침"), fan.getId()));
        assertNotFound(() -> reviewCommentService.deleteComment(reviewId, commentId, fan.getId()));
        assertNotFound(() -> reviewCommentService.getComments(-1L, PageRequest.of(0, 20)));
        assertNotFound(() -> reviewCommentService.addComment(-1L, request("새 댓글"), fan.getId()));

        // 거절된 요청은 아무것도 바꾸지 않음
        assertThat(reviewCommentRepository.findById(commentId).orElseThrow().getDeletedAt()).isNull();
        assertThat(reviewCommentRepository.count()).isEqualTo(1);
    }

    @Test
    void 리뷰를_삭제하면_그_리뷰_댓글의_알림은_목록에서_보이지_않는다() {
        reviewCommentService.addComment(reviewId, request("댓글"), fan.getId());
        assertThat(unreadCount(author)).isEqualTo(1);

        reviewService.deleteReview(reviewId, author.getId());

        assertThat(unreadCount(author)).isZero();
    }

    @Test
    void 동시에_달린_댓글도_댓글_수가_정확하다() throws Exception {
        int count = 10;
        List<User> commenters = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            commenters.add(newUser("rc-concurrent"));
        }
        ExecutorService executor = Executors.newFixedThreadPool(count);
        try {
            List<Future<?>> futures = new ArrayList<>();
            for (User commenter : commenters) {
                futures.add(executor.submit(() ->
                        reviewCommentService.addComment(reviewId, request("동시 댓글"), commenter.getId())));
            }
            for (Future<?> future : futures) {
                future.get(30, TimeUnit.SECONDS);
            }
        } finally {
            executor.shutdownNow();
        }

        assertThat(commentCountOf(reviewId)).isEqualTo(count);
        assertThat(reviewCommentRepository.count()).isEqualTo(count);
        assertThat(notifications("type = 'REVIEW_COMMENT'")).isEqualTo(count);
    }

    private void assertForbidden(Runnable action) {
        assertThatThrownBy(action::run).isInstanceOfSatisfying(BusinessException.class,
                e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.FORBIDDEN));
    }

    private void assertNotFound(Runnable action) {
        assertThatThrownBy(action::run).isInstanceOfSatisfying(BusinessException.class,
                e -> assertThat(e.getErrorCode()).isEqualTo(ErrorCode.NOT_FOUND));
    }

    private long createReview(User user) {
        ReviewRequestDto request = new ReviewRequestDto();
        request.setItunesTrackId(SEQUENCE.incrementAndGet());
        request.setRating(new BigDecimal("4"));
        request.setComment("감상");
        return reviewService.addReview(request, user.getId()).getId();
    }

    private ReviewCommentRequestDto request(String comment) {
        return new ReviewCommentRequestDto(comment);
    }

    private int commentCountOf(long id) {
        return reviewRepository.findById(id).orElseThrow().getCommentCount();
    }

    private int notifications(String condition) {
        return jdbcTemplate.queryForObject("select count(*) from notifications where " + condition, Integer.class);
    }

    private long unreadCount(User user) {
        return notificationInboxService.countUnread(user.getId()).count();
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private void clearData() {
        jdbcTemplate.update("delete from notifications");
        jdbcTemplate.update("delete from review_comments");
    }
}
