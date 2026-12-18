package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Song;

import java.util.List;

// iTunes 번호로 찾은 리뷰 통계. 리뷰가 없는 곡·앨범은 빠짐
public record MusicRatingsResponseDto(List<Rating> songs, List<Rating> albums) {

    public record Rating(Long itunesId, int reviewCount, double averageRating) {

        public static Rating from(Song song) {
            return new Rating(song.getItunesTrackId(), song.getReviewCount(), song.getAverageRating());
        }

        public static Rating from(Album album) {
            return new Rating(album.getItunesCollectionId(), album.getReviewCount(), album.getAverageRating());
        }
    }
}
