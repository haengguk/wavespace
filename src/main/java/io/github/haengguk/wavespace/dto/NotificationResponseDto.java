package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.Notification;
import io.github.haengguk.wavespace.models.NotificationType;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubject;
import io.github.haengguk.wavespace.models.ReviewSubjectType;

import java.time.LocalDateTime;

// 팔로우이면 target과 comment가 null, 좋아요이면 comment가 null
public record NotificationResponseDto(
        Long id,
        NotificationType type,
        LocalDateTime createdAt,
        boolean read,
        Actor actor,
        Target target,
        Comment comment) {

    public static final int COMMENT_PREVIEW_LENGTH = 80;

    public record Actor(Long id, String username, String avatarPath, boolean operator) {
    }

    // 리뷰이면 곡·앨범의 제목과 커버, 글·리스트이면 제목. 리뷰의 targetType·itunesId는 링크용(곡은 트랙 ID, 앨범은 컬렉션 ID)
    public record Target(Long id, String title, String imageUrl, ReviewSubjectType targetType, Long itunesId) {
    }

    // preview는 댓글 앞 80자
    public record Comment(Long id, String preview) {
    }

    public static NotificationResponseDto of(Notification notification, Target target, Comment comment) {
        return new NotificationResponseDto(notification.getId(), notification.getType(),
                notification.getCreatedAt(), notification.isRead(),
                new Actor(notification.getActor().getId(), notification.getActor().getDisplayName(),
                        notification.getActor().getAvatarPath(), notification.getActor().isOperator()),
                target, comment);
    }

    public static Target targetOf(Review review) {
        ReviewSubject subject = ReviewSubject.of(review);
        return new Target(review.getId(), subject.title(), subject.imageUrl(), subject.type(), subject.itunesId());
    }

    public static Target targetOf(Post post) {
        return new Target(post.getId(), post.getTitle(), null, null, null);
    }

    public static Target targetOf(MusicList list) {
        return new Target(list.getId(), list.getTitle(), null, null, null);
    }

    public static Comment commentOf(Long commentId, String text) {
        return new Comment(commentId, preview(text));
    }

    private static String preview(String text) {
        if (text == null) {
            return "";
        }
        int codePoints = text.codePointCount(0, text.length());
        if (codePoints <= COMMENT_PREVIEW_LENGTH) {
            return text;
        }
        return text.substring(0, text.offsetByCodePoints(0, COMMENT_PREVIEW_LENGTH));
    }
}
