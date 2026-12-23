package io.github.haengguk.wavespace.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.github.haengguk.wavespace.models.Post;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
public class PostResponseDto {
    private Long id;
    private String title;
    private String content;
    private LocalDateTime createdAt;
    private Long userId;
    private String username;
    private String avatarPath;
    private boolean operator;
    private int commentCount;
    private int likeCount;
    private boolean liked;
    private boolean notice;
    // 글 상세에서만 조회하는 값. 조회하지 않은 목록·작성·수정 응답에서는 필드째 생략
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Boolean followedByMe;

    // 연결된 곡 정보
    private Long songId;
    private String songTitle;
    private String songArtist;
    private String songImageUrl;
    // 곡·아티스트 화면 주소용. 화면 주소는 내부 번호가 아니라 iTunes 번호
    private Long songItunesTrackId;
    private Long songItunesArtistId;

    public static PostResponseDto from(Post post, boolean liked, boolean followedByMe) {
        PostResponseDto dto = from(post, liked);
        dto.setFollowedByMe(followedByMe);
        return dto;
    }

    public static PostResponseDto from(Post post, boolean liked) {
        PostResponseDto dto = from(post);
        dto.setLiked(liked);
        return dto;
    }

    public static PostResponseDto from(Post post) {
        PostResponseDto dto = new PostResponseDto();
        dto.setId(post.getId());
        dto.setTitle(post.getTitle());
        dto.setContent(post.getContent());
        dto.setCreatedAt(post.getCreatedAt());
        dto.setLikeCount(post.getLikeCount());
        dto.setCommentCount(post.getCommentCount());
        dto.setNotice(post.isNotice());
        if (post.getUser() != null) {
            dto.setUserId(post.getUser().getId());
            dto.setUsername(post.getUser().getDisplayName());
            dto.setAvatarPath(post.getUser().getAvatarPath());
            dto.setOperator(post.getUser().isOperator());
        }
        if (post.getSong() != null) {
            dto.setSongId(post.getSong().getId());
            dto.setSongTitle(post.getSong().getTitle());
            dto.setSongArtist(post.getSong().getArtist());
            dto.setSongImageUrl(post.getSong().visibleImageUrl());
            dto.setSongItunesTrackId(post.getSong().getItunesTrackId());
            dto.setSongItunesArtistId(post.getSong().getItunesArtistId());
        }
        return dto;
    }
}
