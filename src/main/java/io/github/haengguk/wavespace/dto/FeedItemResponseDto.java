package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Activity;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.ActivityType;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.models.Song;

import java.math.BigDecimal;
import java.time.LocalDateTime;

// 피드와 프로필 최근 활동의 한 항목. 지금은 평가(REVIEW)만 내보냄
public record FeedItemResponseDto(
        Long activityId,
        ActivityType type,
        LocalDateTime createdAt,
        Actor actor,
        ReviewSummary review) {

    public record Actor(Long id, String username, String avatarPath, boolean operator) {
    }

    public record ReviewSummary(
            Long id,
            BigDecimal rating,
            String headline,
            String comment,
            int likeCount,
            int commentCount,
            boolean liked,
            // 곡 리뷰가 아니면 null
            SongResponseDto song,
            ReviewSubjectType targetType,
            Long itunesCollectionId,
            String albumTitle,
            String albumArtist,
            String albumImageUrl,
            // 아티스트 리뷰가 아니면 null. artistImage는 찾은 사진이 없어도 null
            Long itunesArtistId,
            String artistName,
            ArtistImageDto artistImage) {
    }

    // artistImage는 아티스트 리뷰일 때 응답에 쓸 사진. 고르는 규칙은 ArtistMediaResolver
    public static FeedItemResponseDto ofReview(Activity activity, Review review, boolean liked,
            ArtistImageDto artistImage) {
        Song song = review.getSong();
        Album album = review.getAlbum();
        Artist artist = review.getArtist();
        ReviewSummary summary = switch (review.getSubjectType()) {
            case SONG -> new ReviewSummary(review.getId(), review.getRating(), review.getHeadline(),
                    review.getComment(), review.getLikeCount(), review.getCommentCount(), liked, SongResponseDto.from(song),
                    ReviewSubjectType.SONG, null, null, null, null, null, null, null);
            case ALBUM -> new ReviewSummary(review.getId(), review.getRating(), review.getHeadline(),
                    review.getComment(), review.getLikeCount(), review.getCommentCount(), liked, null,
                    ReviewSubjectType.ALBUM, album.getItunesCollectionId(), album.getTitle(), album.getArtist(),
                    album.visibleImageUrl(), null, null, null);
            case ARTIST -> new ReviewSummary(review.getId(), review.getRating(), review.getHeadline(),
                    review.getComment(), review.getLikeCount(), review.getCommentCount(), liked, null,
                    ReviewSubjectType.ARTIST, null, null, null, null, artist.getItunesArtistId(), artist.getName(),
                    artistImage);
        };
        return new FeedItemResponseDto(activity.getId(), activity.getType(), activity.getCreatedAt(),
                actorOf(activity), summary);
    }

    private static Actor actorOf(Activity activity) {
        return new Actor(activity.getActor().getId(), activity.getActor().getDisplayName(),
                activity.getActor().getAvatarPath(), activity.getActor().isOperator());
    }
}
