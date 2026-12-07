package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.MusicListComment;
import io.github.haengguk.wavespace.models.NotificationType;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewComment;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.NotificationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

// 알림을 만들고 지우는 유일한 곳. 원래 행동과 같은 트랜잭션에서만 호출할 수 있어 알림 실패 시 행동도 롤백
@Service
@Transactional(propagation = Propagation.MANDATORY)
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    public void notifyFollow(Long followerId, Long followeeId) {
        if (!followerId.equals(followeeId)) {
            notificationRepository.insertFollow(followeeId, followerId, LocalDateTime.now());
        }
    }

    public void notifyReviewLike(Review review, Long actorId) {
        notifyLike(NotificationType.REVIEW_LIKE, ownerIdOf(review.getUser()), actorId, review.getId());
    }

    public void notifyPostLike(Post post, Long actorId) {
        notifyLike(NotificationType.POST_LIKE, ownerIdOf(post.getUser()), actorId, post.getId());
    }

    public void notifyListLike(MusicList list, Long actorId) {
        notifyLike(NotificationType.LIST_LIKE, ownerIdOf(list.getUser()), actorId, list.getId());
    }

    public void notifyPostComment(Post post, PostComment comment) {
        notifyComment(NotificationType.POST_COMMENT, ownerIdOf(post.getUser()), ownerIdOf(comment.getUser()),
                post.getId(), comment.getId());
    }

    public void notifyListComment(MusicList list, MusicListComment comment) {
        notifyComment(NotificationType.LIST_COMMENT, ownerIdOf(list.getUser()), ownerIdOf(comment.getUser()),
                list.getId(), comment.getId());
    }

    public void notifyReviewComment(Review review, ReviewComment comment) {
        notifyComment(NotificationType.REVIEW_COMMENT, ownerIdOf(review.getUser()), ownerIdOf(comment.getUser()),
                review.getId(), comment.getId());
    }

    public void cancelFollow(Long followerId, Long followeeId) {
        notificationRepository.deleteUnreadFollow(followerId, followeeId);
    }

    public void cancelReviewLike(Long reviewId, Long actorId) {
        notificationRepository.deleteUnreadLike(actorId, NotificationType.REVIEW_LIKE, reviewId);
    }

    public void cancelPostLike(Long postId, Long actorId) {
        notificationRepository.deleteUnreadLike(actorId, NotificationType.POST_LIKE, postId);
    }

    public void cancelListLike(Long listId, Long actorId) {
        notificationRepository.deleteUnreadLike(actorId, NotificationType.LIST_LIKE, listId);
    }

    public void removePostCommentNotification(Long commentId) {
        notificationRepository.deleteByComment(NotificationType.POST_COMMENT, commentId);
    }

    public void removeListCommentNotification(Long commentId) {
        notificationRepository.deleteByComment(NotificationType.LIST_COMMENT, commentId);
    }

    public void removeReviewCommentNotification(Long commentId) {
        notificationRepository.deleteByComment(NotificationType.REVIEW_COMMENT, commentId);
    }

    // 탈퇴자가 받은 알림과 보낸 알림 모두 삭제
    public void removeAllOf(Long userId) {
        notificationRepository.deleteAllByUserId(userId);
    }

    private void notifyLike(NotificationType type, Long recipientId, Long actorId, Long targetId) {
        if (isNotifiable(recipientId, actorId)) {
            notificationRepository.insertLike(recipientId, actorId, type.name(), targetId, LocalDateTime.now());
        }
    }

    private void notifyComment(NotificationType type, Long recipientId, Long actorId, Long targetId, Long commentId) {
        if (isNotifiable(recipientId, actorId)) {
            notificationRepository.insertComment(recipientId, actorId, type.name(), targetId, commentId,
                    LocalDateTime.now());
        }
    }

    // 작성자 정보가 없는 오래된 리뷰와 자기 자신은 제외
    private boolean isNotifiable(Long recipientId, Long actorId) {
        return recipientId != null && !recipientId.equals(actorId);
    }

    // 지연 로딩 프록시의 식별자만 읽어 사용자 행을 따로 조회하지 않음
    private Long ownerIdOf(User owner) {
        return owner == null ? null : owner.getId();
    }
}
