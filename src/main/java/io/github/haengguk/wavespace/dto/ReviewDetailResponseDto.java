package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

// 리뷰 고유 주소 화면용 응답. 곡·앨범·아티스트 리뷰를 같은 모양의 target으로 내려 줌
public record ReviewDetailResponseDto(
        Long id,
        BigDecimal rating,
        String headline,
        String comment,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        int likeCount,
        int commentCount,
        boolean liked,
        Author author,
        Target target,
        Listening listening) {

    public record Author(Long id, String username, String avatarPath) {
    }

    // 곡 리뷰일 때만 songId가 채워짐. itunesId는 곡은 트랙 ID, 앨범은 컬렉션 ID, 아티스트는 아티스트 ID
    public record Target(
            ReviewSubjectType type,
            Long itunesId,
            Long songId,
            String title,
            String artist,
            String imageUrl,
            Integer releaseYear,
            double averageRating,
            int reviewCount,
            // 아티스트 리뷰의 사진과 머리 배경(Fanart.tv 또는 위키미디어). 곡·앨범이거나 찾지 못하면 null
            ArtistImageDto artistImage,
            ArtistBannerDto artistBanner) {
    }

    // 작성자가 이 대상을 들은 기록의 수와 마지막 날짜. 기록이 없으면 응답의 listening 자체가 null
    public record Listening(long count, LocalDate lastListenedOn) {
    }

    // 아티스트는 집계를 저장하지 않으므로 호출자가 센 평가 수·평균을 받음. 곡·앨범 리뷰에서는 쓰지 않음
    public record SubjectStats(int reviewCount, double averageRating) {
    }

    // artistImage·artistBanner는 아티스트 리뷰일 때 응답에 쓸 사진과 배경. 고르는 규칙은 ArtistMediaResolver
    public static ReviewDetailResponseDto from(Review review, boolean liked, Listening listening,
            SubjectStats artistStats, ArtistImageDto artistImage, ArtistBannerDto artistBanner) {
        return new ReviewDetailResponseDto(review.getId(), review.getRating(), review.getHeadline(),
                review.getComment(),
                review.getCreatedAt(), review.getUpdatedAt(), review.getLikeCount(), review.getCommentCount(), liked,
                authorOf(review.getUser()), targetOf(review, artistStats, artistImage, artistBanner), listening);
    }

    private static Author authorOf(User user) {
        return user == null ? null : new Author(user.getId(), user.getDisplayName(), user.getAvatarPath());
    }

    private static Target targetOf(Review review, SubjectStats artistStats, ArtistImageDto artistImage,
            ArtistBannerDto artistBanner) {
        return switch (review.getSubjectType()) {
            case ALBUM -> targetOf(review.getAlbum());
            case SONG -> targetOf(review.getSong());
            case ARTIST -> targetOf(review.getArtist(), artistStats, artistImage, artistBanner);
        };
    }

    // 커버 자리는 비우고 아티스트 사진을 따로 전달. 크레딧은 화면이 함께 표기
    private static Target targetOf(Artist artist, SubjectStats stats, ArtistImageDto artistImage,
            ArtistBannerDto artistBanner) {
        return new Target(ReviewSubjectType.ARTIST, artist.getItunesArtistId(), null, artist.getName(), null, null,
                null, stats.averageRating(), stats.reviewCount(), artistImage, artistBanner);
    }

    private static Target targetOf(Album album) {
        return new Target(ReviewSubjectType.ALBUM, album.getItunesCollectionId(), null, album.getTitle(),
                album.getArtist(), album.visibleImageUrl(), album.getReleaseYear(), album.getAverageRating(),
                album.getReviewCount(), null, null);
    }

    private static Target targetOf(Song song) {
        // 발매 연도를 모르는 곡은 0으로 저장되어 있어 null로 바꿔 내려 줌
        Integer releaseYear = song.getReleaseYear() == 0 ? null : song.getReleaseYear();
        return new Target(ReviewSubjectType.SONG, song.getItunesTrackId(), song.getId(), song.getTitle(),
                song.getArtist(), song.visibleImageUrl(), releaseYear, song.getAverageRating(),
                song.getReviewCount(), null, null);
    }
}
