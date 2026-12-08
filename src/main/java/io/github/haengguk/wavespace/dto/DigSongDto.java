package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Song;

// 디깅 카드의 곡 정보. 평가가 없으면 화면이 별점 표기를 생략
public record DigSongDto(
        Long itunesTrackId,
        String title,
        String artist,
        Long itunesArtistId,
        String album,
        String imageUrl,
        String genre,
        int releaseYear,
        Integer durationMs,
        double averageRating,
        int reviewCount) {

    public static DigSongDto from(Song song) {
        return new DigSongDto(song.getItunesTrackId(), song.getTitle(), song.getArtist(), song.getItunesArtistId(),
                song.getAlbum(), song.visibleImageUrl(), song.getGenre(), song.getReleaseYear(), song.getDurationMs(),
                song.getAverageRating(), song.getReviewCount());
    }
}
