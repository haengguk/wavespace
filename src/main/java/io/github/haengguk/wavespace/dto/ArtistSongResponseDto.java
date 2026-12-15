package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Song;

// 아티스트 인기 곡 한 줄. 저장된 곡이 아니면 id는 null이고 통계는 0.
// previewUrl은 바뀔 수 있는 iTunes 30초 미리듣기 주소라 저장하지 않고 조회 결과 그대로 전달
public record ArtistSongResponseDto(
        Long id,
        Long itunesTrackId,
        String title,
        String artist,
        String album,
        Long itunesCollectionId,
        String imageUrl,
        String genre,
        Integer releaseYear,
        Integer durationMs,
        String previewUrl,
        double averageRating,
        int reviewCount) {

    public static ArtistSongResponseDto of(ItunesResultDto track, Song stored) {
        Song fresh = track.toSong();
        return new ArtistSongResponseDto(
                stored == null ? null : stored.getId(),
                track.getTrackId(),
                track.getTrackName(),
                track.getArtistName(),
                track.getCollectionName(),
                track.getCollectionId(),
                track.getArtworkUrl100(),
                track.getPrimaryGenreName(),
                track.getReleaseDate() == null ? null : yearOrNull(fresh.getReleaseYear()),
                fresh.getDurationMs(),
                track.getPreviewUrl(),
                stored == null ? 0.0 : stored.getAverageRating(),
                stored == null ? 0 : stored.getReviewCount());
    }

    // iTunes 목록에 없는 저장된 곡. 미리듣기 주소를 모르므로 화면이 누를 때 조회
    public static ArtistSongResponseDto from(Song song) {
        return new ArtistSongResponseDto(
                song.getId(),
                song.getItunesTrackId(),
                song.getTitle(),
                song.getArtist(),
                song.getAlbum(),
                song.getItunesCollectionId(),
                song.visibleImageUrl(),
                song.getGenre(),
                yearOrNull(song.getReleaseYear()),
                song.getDurationMs(),
                null,
                song.getAverageRating(),
                song.getReviewCount());
    }

    private static Integer yearOrNull(int year) {
        return year > 0 ? year : null;
    }
}
