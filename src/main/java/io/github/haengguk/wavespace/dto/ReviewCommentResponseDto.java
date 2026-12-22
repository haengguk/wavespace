package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReviewComment;

import java.time.LocalDateTime;

// 리뷰 댓글에는 좋아요가 없음
public record ReviewCommentResponseDto(
        Long id,
        String content,
        LocalDateTime createdAt,
        Long userId,
        String username,
        String avatarPath,
        boolean operator) {

    public static ReviewCommentResponseDto from(ReviewComment comment) {
        return new ReviewCommentResponseDto(comment.getId(), comment.getComment(), comment.getCreatedAt(),
                comment.getUser().getId(), comment.getUser().getDisplayName(),
                comment.getUser().getAvatarPath(), comment.getUser().isOperator());
    }
}
