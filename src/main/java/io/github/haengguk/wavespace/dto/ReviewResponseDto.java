package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
public class ReviewResponseDto {
    private Long id;
    private BigDecimal rating;
    private String headline;
    private String comment;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private Long userId;
    private String username;
    private String avatarPath;
    private boolean operator;
    private int likeCount;
    private int commentCount;
    private boolean liked;
    // 새로 평가하면서 나중에 듣기에서 뺐는지. 작성 응답에서만 true가 될 수 있음
    private boolean removedFromListenLater;
    // 같은 사람이 그날 쓴 글 리뷰를 더 접어 두었을 때만. 조건 없는 최신순 목록에서만 채움
    private MoreReviewsDto<ReviewResponseDto> moreReviews;

    // 곡 정보
    private Long songId;
    private Long songItunesTrackId;
    private String songTitle;
    private String songArtist;
    private String songImageUrl;

    // 대상 구분과 앨범·아티스트 정보. 대상 종류에 맞는 필드만 채우고 나머지는 null
    private ReviewSubjectType targetType = ReviewSubjectType.SONG;
    private Long itunesCollectionId;
    private String albumTitle;
    private String albumArtist;
    private String albumImageUrl;
    private Long itunesArtistId;
    private String artistName;
    // 아티스트 리뷰가 아니거나 찾은 사진이 없으면 null
    private ArtistImageDto artistImage;

    // artistImage는 아티스트 리뷰일 때 응답에 쓸 사진. 고르는 규칙은 ArtistMediaResolver
    public static ReviewResponseDto from(Review review, boolean liked, ArtistImageDto artistImage) {
        ReviewResponseDto dto = from(review, artistImage);
        dto.setLiked(liked);
        return dto;
    }

    public static ReviewResponseDto from(Review review, ArtistImageDto artistImage) {
        ReviewResponseDto dto = new ReviewResponseDto();
        dto.setId(review.getId());
        dto.setRating(review.getRating());
        dto.setHeadline(review.getHeadline());
        dto.setComment(review.getComment());
        dto.setCreatedAt(review.getCreatedAt());
        dto.setUpdatedAt(review.getUpdatedAt());
        dto.setLikeCount(review.getLikeCount());
        dto.setCommentCount(review.getCommentCount());

        if (review.getUser() != null) {
            dto.setUserId(review.getUser().getId());
            dto.setUsername(review.getUser().getDisplayName());
            dto.setAvatarPath(review.getUser().getAvatarPath());
            dto.setOperator(review.getUser().isOperator());
        }

        dto.setTargetType(review.getSubjectType());
        switch (review.getSubjectType()) {
            case SONG -> {
                dto.setSongId(review.getSong().getId());
                dto.setSongItunesTrackId(review.getSong().getItunesTrackId());
                dto.setSongTitle(review.getSong().getTitle());
                dto.setSongArtist(review.getSong().getArtist());
                dto.setSongImageUrl(review.getSong().visibleImageUrl());
            }
            case ALBUM -> {
                dto.setItunesCollectionId(review.getAlbum().getItunesCollectionId());
                dto.setAlbumTitle(review.getAlbum().getTitle());
                dto.setAlbumArtist(review.getAlbum().getArtist());
                dto.setAlbumImageUrl(review.getAlbum().visibleImageUrl());
            }
            case ARTIST -> {
                dto.setItunesArtistId(review.getArtist().getItunesArtistId());
                dto.setArtistName(review.getArtist().getName());
                dto.setArtistImage(artistImage);
            }
        }
        return dto;
    }
}
