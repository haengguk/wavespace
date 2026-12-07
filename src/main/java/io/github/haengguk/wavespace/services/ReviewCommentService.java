package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ReviewCommentRequestDto;
import io.github.haengguk.wavespace.dto.ReviewCommentResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewComment;
import io.github.haengguk.wavespace.repositories.ReviewCommentRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.function.Supplier;

@Service
@Transactional(readOnly = true)
public class ReviewCommentService {

    private static final String REVIEW_NOT_FOUND = "해당 리뷰가 없습니다.";
    private static final String COMMENT_NOT_FOUND = "해당 댓글이 없습니다.";

    private final ReviewRepository reviewRepository;
    private final ReviewCommentRepository reviewCommentRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public ReviewCommentService(ReviewRepository reviewRepository, ReviewCommentRepository reviewCommentRepository,
            UserRepository userRepository, NotificationService notificationService) {
        this.reviewRepository = reviewRepository;
        this.reviewCommentRepository = reviewCommentRepository;
        this.userRepository = userRepository;
        this.notificationService = notificationService;
    }

    public Page<ReviewCommentResponseDto> getComments(Long reviewId, Pageable pageable) {
        if (!reviewRepository.existsByIdAndDeletedAtIsNull(reviewId)) {
            throw reviewNotFound();
        }
        return reviewCommentRepository.findByReviewIdAndDeletedAtIsNull(reviewId, pageable)
                .map(ReviewCommentResponseDto::from);
    }

    // 리뷰 행을 잠가 동시 댓글이 댓글 수를 덮어쓰지 않게 함. 삭제된 리뷰는 잠금 조회에서 제외
    @Transactional
    public ReviewCommentResponseDto addComment(Long reviewId, ReviewCommentRequestDto request, Long userId) {
        Review review = reviewRepository.findByIdForUpdate(reviewId).orElseThrow(this::reviewNotFound);

        ReviewComment comment = new ReviewComment(review, userRepository.getReferenceById(userId),
                request.comment().trim());
        review.increaseCommentCount();
        ReviewComment saved = reviewCommentRepository.save(comment);
        notificationService.notifyReviewComment(review, saved);
        return ReviewCommentResponseDto.from(saved);
    }

    @Transactional
    public ReviewCommentResponseDto updateComment(Long reviewId, Long commentId, ReviewCommentRequestDto request,
            Long userId) {
        ReviewComment comment = findOwnedComment(reviewId, commentId, userId);
        comment.update(request.comment().trim());
        return ReviewCommentResponseDto.from(comment);
    }

    @Transactional
    public void deleteComment(Long reviewId, Long commentId, Long userId) {
        removeComment(reviewId, () -> findOwnedComment(reviewId, commentId, userId));
    }

    // 신고 숨기기. 작성자 확인만 생략하고 카운터·알림 정리는 작성자 삭제와 같은 경로
    @Transactional
    public void hideComment(Long commentId) {
        Long reviewId = findActiveComment(commentId).getReview().getId();
        removeComment(reviewId, () -> findActiveComment(commentId));
    }

    // 리뷰를 먼저 잠가 같은 댓글의 동시 삭제가 카운터를 두 번 차감하지 않게 함
    private void removeComment(Long reviewId, Supplier<ReviewComment> commentAfterLock) {
        Review review = reviewRepository.findByIdForUpdate(reviewId).orElseThrow(this::reviewNotFound);
        ReviewComment comment = commentAfterLock.get();

        review.decreaseCommentCount();
        comment.markDeleted();
        notificationService.removeReviewCommentNotification(comment.getId());
    }

    private ReviewComment findActiveComment(Long commentId) {
        return reviewCommentRepository.findByIdAndDeletedAtIsNull(commentId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, COMMENT_NOT_FOUND));
    }

    private ReviewComment findOwnedComment(Long reviewId, Long commentId, Long userId) {
        ReviewComment comment = findActiveComment(commentId);
        if (!comment.getReview().getId().equals(reviewId)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "해당 리뷰의 댓글이 아닙니다.");
        }
        if (comment.getReview().getDeletedAt() != null) {
            throw reviewNotFound();
        }
        if (!comment.isWrittenBy(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "댓글 작성자만 수정하거나 삭제할 수 있습니다.");
        }
        return comment;
    }

    private BusinessException reviewNotFound() {
        return new BusinessException(ErrorCode.NOT_FOUND, REVIEW_NOT_FOUND);
    }
}
