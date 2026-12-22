package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.PostComment;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
public class PostCommentResponseDto {
    private Long id;
    private String content;
    private LocalDateTime createdAt;
    private int likeCount;
    private boolean liked;
    private Long userId;
    private String username;
    private String avatarPath;
    private boolean operator;

    public static PostCommentResponseDto from(PostComment comment, boolean liked) {
        PostCommentResponseDto dto = from(comment);
        dto.setLiked(liked);
        return dto;
    }

    public static PostCommentResponseDto from(PostComment comment) {
        PostCommentResponseDto dto = new PostCommentResponseDto();
        dto.setId(comment.getId());
        dto.setContent(comment.getComment());
        dto.setCreatedAt(comment.getCreatedAt());
        dto.setLikeCount(comment.getLikeCount());

        if (comment.getUser() != null) {
            dto.setUserId(comment.getUser().getId());
            dto.setUsername(comment.getUser().getDisplayName());
            dto.setAvatarPath(comment.getUser().getAvatarPath());
            dto.setOperator(comment.getUser().isOperator());
        }

        return dto;
    }
}
