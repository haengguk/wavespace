package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistReviewStats;

// 최근 평가된 곡·앨범·아티스트 한 칸. itunesId는 곡은 트랙 ID, 앨범은 컬렉션 ID, 아티스트는 아티스트 ID.
// 아티스트는 title이 이름이고 artist·imageUrl이 null, 사진은 artistImage. 곡·앨범은 artistImage가 null
public record RecentReviewSubjectResponseDto(
        ReviewSubjectType type,
        Long itunesId,
        String title,
        String artist,
        Long itunesArtistId,
        String imageUrl,
        ArtistImageDto artistImage,
        double averageRating,
        long reviewCount) {

    public static RecentReviewSubjectResponseDto from(Song song) {
        return new RecentReviewSubjectResponseDto(ReviewSubjectType.SONG, song.getItunesTrackId(), song.getTitle(),
                song.getArtist(), song.getItunesArtistId(), song.visibleImageUrl(), null, song.getAverageRating(),
                song.getReviewCount());
    }

    public static RecentReviewSubjectResponseDto from(Album album) {
        return new RecentReviewSubjectResponseDto(ReviewSubjectType.ALBUM, album.getItunesCollectionId(),
                album.getTitle(), album.getArtist(), album.getItunesArtistId(), album.visibleImageUrl(), null,
                album.getAverageRating(), album.getReviewCount());
    }

    // 아티스트 평가는 아티스트 행에 저장하지 않아 집계를 따로 받음
    public static RecentReviewSubjectResponseDto from(Artist artist, ArtistImageDto image, ArtistReviewStats stats) {
        Double average = stats == null ? null : stats.averageRating();
        return new RecentReviewSubjectResponseDto(ReviewSubjectType.ARTIST, artist.getItunesArtistId(),
                artist.getName(), null, artist.getItunesArtistId(), null, image, average == null ? 0.0 : average,
                stats == null ? 0 : stats.reviewCount());
    }
}
