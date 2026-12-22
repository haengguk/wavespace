package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Post;

import java.time.LocalDateTime;

// 커뮤니티 맨 위의 공지 한 줄. 본문은 글 상세에서 조회
public record PostNoticeResponseDto(Long id, String title, int commentCount, LocalDateTime createdAt) {

    public static PostNoticeResponseDto from(Post post) {
        return new PostNoticeResponseDto(post.getId(), post.getTitle(), post.getCommentCount(), post.getCreatedAt());
    }
}
