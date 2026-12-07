package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Post;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
public class BoardResponseDto {
    private Long id;
    private String title;
    private int commentCount;
    private int likeCount;
    private LocalDateTime createdAt;

    // 추천 게시글에만 포함되는 곡 정보
    private String songTitle;
    private String songImageUrl;

    public static BoardResponseDto from(Post post) {
        BoardResponseDto dto = new BoardResponseDto();
        dto.setId(post.getId());
        dto.setTitle(post.getTitle());
        dto.setLikeCount(post.getLikeCount());
        dto.setCommentCount(post.getCommentCount());
        dto.setCreatedAt(post.getCreatedAt());

        if (post.getSong() != null) {
            dto.setSongTitle(post.getSong().getTitle());
            dto.setSongImageUrl(post.getSong().visibleImageUrl());
        }

        return dto;
    }
}
