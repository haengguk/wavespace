package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Post;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

// 곡 상세에서 추천글을 가볍게 나열하는 응답
@Getter
@Setter
@NoArgsConstructor
public class SongPostResponseDto {
    private Long id;
    private String title;
    private LocalDateTime createdAt;
    private Long userId;
    private String username;
    private String avatarPath;
    private boolean operator;

    public static SongPostResponseDto from(Post post) {
        SongPostResponseDto dto = new SongPostResponseDto();
        dto.setId(post.getId());
        dto.setTitle(post.getTitle());
        dto.setCreatedAt(post.getCreatedAt());
        if (post.getUser() != null) {
            dto.setUserId(post.getUser().getId());
            dto.setUsername(post.getUser().getDisplayName());
            dto.setAvatarPath(post.getUser().getAvatarPath());
            dto.setOperator(post.getUser().isOperator());
        }
        return dto;
    }
}
