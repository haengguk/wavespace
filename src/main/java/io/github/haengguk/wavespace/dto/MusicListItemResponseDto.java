package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.MusicListItem;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.Song;

import java.time.LocalDateTime;

// itunesId는 곡이면 트랙 ID, 앨범이면 컬렉션 ID, 아티스트면 아티스트 ID. songId는 곡일 때만 채움.
// genre·averageRating·reviewCount·addedAt은 상세 화면의 정렬·필터용.
// 아티스트는 title에 이름, 사진은 artistImage(고르는 규칙은 ArtistMediaResolver). 평가 집계는 행에 없어 0
public record MusicListItemResponseDto(
        Long itemId,
        int position,
        ReviewTargetType type,
        Long itunesId,
        Long songId,
        String title,
        String artist,
        String imageUrl,
        Integer releaseYear,
        String genre,
        double averageRating,
        int reviewCount,
        LocalDateTime addedAt,
        String note,
        ArtistImageDto artistImage) {

    public static MusicListItemResponseDto from(MusicListItem item, ArtistImageDto artistImage) {
        if (item.getArtist() != null) {
            Artist artist = item.getArtist();
            return new MusicListItemResponseDto(item.getId(), item.getPosition(), ReviewTargetType.ARTIST,
                    artist.getItunesArtistId(), null, artist.getName(), null, null, null, null, 0.0, 0,
                    item.getCreatedAt(), item.getNote(), artistImage);
        }
        if (item.getSong() != null) {
            Song song = item.getSong();
            return new MusicListItemResponseDto(item.getId(), item.getPosition(), ReviewTargetType.SONG,
                    song.getItunesTrackId(), song.getId(), song.getTitle(), song.getArtist(), song.visibleImageUrl(),
                    song.getReleaseYear() > 0 ? song.getReleaseYear() : null, song.getGenre(), song.getAverageRating(),
                    song.getReviewCount(), item.getCreatedAt(), item.getNote(), null);
        }
        Album album = item.getAlbum();
        return new MusicListItemResponseDto(item.getId(), item.getPosition(), ReviewTargetType.ALBUM,
                album.getItunesCollectionId(), null, album.getTitle(), album.getArtist(), album.visibleImageUrl(),
                album.getReleaseYear(), album.getGenre(), album.getAverageRating(), album.getReviewCount(),
                item.getCreatedAt(), item.getNote(), null);
    }
}
