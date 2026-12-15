package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Song;

// 디깅 카드의 곡 정보. 평가가 없으면 화면이 별점 표기를 생략.
// storeUrl은 Apple Music 배지가 연결할 곡 페이지. 스토어에서 내려간 곡이면 null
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
        String storeUrl,
        double averageRating,
        int reviewCount) {

    public static DigSongDto from(Song song) {
        return new DigSongDto(song.getItunesTrackId(), song.getTitle(), song.getArtist(), song.getItunesArtistId(),
                song.getAlbum(), song.visibleImageUrl(), song.getGenre(), song.getReleaseYear(), song.getDurationMs(),
                song.isActive() ? song.getStoreUrl() : null, song.getAverageRating(), song.getReviewCount());
    }
}
