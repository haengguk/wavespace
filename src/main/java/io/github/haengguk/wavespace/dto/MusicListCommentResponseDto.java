package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.MusicListComment;

import java.time.LocalDateTime;

// 리스트 댓글에는 좋아요가 없음
public record MusicListCommentResponseDto(
        Long id,
        String content,
        LocalDateTime createdAt,
        Long userId,
        String username,
        String avatarPath,
        boolean operator) {

    public static MusicListCommentResponseDto from(MusicListComment comment) {
        return new MusicListCommentResponseDto(comment.getId(), comment.getComment(), comment.getCreatedAt(),
                comment.getUser().getId(), comment.getUser().getDisplayName(),
                comment.getUser().getAvatarPath(), comment.getUser().isOperator());
    }
}
