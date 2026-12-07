package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.ProfilePick;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.Song;

// itunesId는 곡이면 트랙 ID, 앨범이면 컬렉션 ID. songId는 곡일 때만 채움
public record ProfilePickResponseDto(
        int position,
        ReviewTargetType type,
        Long itunesId,
        Long songId,
        String title,
        String artist,
        String imageUrl,
        Integer releaseYear) {

    public static ProfilePickResponseDto from(ProfilePick pick) {
        if (pick.getSong() != null) {
            Song song = pick.getSong();
            return new ProfilePickResponseDto(pick.getPosition(), ReviewTargetType.SONG, song.getItunesTrackId(),
                    song.getId(), song.getTitle(), song.getArtist(), song.visibleImageUrl(),
                    song.getReleaseYear() > 0 ? song.getReleaseYear() : null);
        }
        Album album = pick.getAlbum();
        return new ProfilePickResponseDto(pick.getPosition(), ReviewTargetType.ALBUM, album.getItunesCollectionId(),
                null, album.getTitle(), album.getArtist(), album.visibleImageUrl(), album.getReleaseYear());
    }
}
