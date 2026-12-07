package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.Song;

// 들은 기록·나중에 듣기 목록의 대상 요약. itunesId는 곡이면 트랙 ID, 앨범이면 컬렉션 ID, 아티스트면 아티스트 ID이고 songId는 곡일 때만 채움.
// 아티스트는 title에 이름을 담고 artist·imageUrl 대신 artistImage(고르는 규칙은 ArtistMediaResolver)
public record MusicTargetResponseDto(
        ReviewTargetType type,
        Long itunesId,
        Long songId,
        String title,
        String artist,
        String imageUrl,
        Integer releaseYear,
        ArtistImageDto artistImage) {

    public static MusicTargetResponseDto of(Song song) {
        // 발매 연도를 모르는 곡은 0으로 저장되어 있어 null로 바꿔 내려 줌
        return new MusicTargetResponseDto(ReviewTargetType.SONG, song.getItunesTrackId(), song.getId(),
                song.getTitle(), song.getArtist(), song.visibleImageUrl(),
                song.getReleaseYear() > 0 ? song.getReleaseYear() : null, null);
    }

    public static MusicTargetResponseDto of(Album album) {
        return new MusicTargetResponseDto(ReviewTargetType.ALBUM, album.getItunesCollectionId(), null,
                album.getTitle(), album.getArtist(), album.visibleImageUrl(), album.getReleaseYear(), null);
    }

    public static MusicTargetResponseDto of(Artist artist, ArtistImageDto image) {
        return new MusicTargetResponseDto(ReviewTargetType.ARTIST, artist.getItunesArtistId(), null,
                artist.getName(), null, null, null, image);
    }
}
