package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class SongResponseDto {
    private Long id;
    // 평가 요약·리뷰·내 평가를 조회할 곡 번호. 저장된 곡은 자기 번호, 저장 전이면 같은 곡으로 저장된 다른 판의 번호, 없으면 null
    private Long ratingSongId;
    private Long itunesTrackId;
    private String title;
    private String artist;
    private String album;
    private String imageUrl;
    private String genre;
    private Long itunesArtistId;
    private Long itunesCollectionId;
    private int releaseYear;
    private Integer durationMs;
    // Apple 배지가 연결할 스토어 곡 페이지. 아직 알 수 없거나 스토어에서 내려간 곡이면 null
    private String storeUrl;
    private CatalogStatus catalogStatus = CatalogStatus.ACTIVE;
    private int likeCount;
    private double averageRating;
    private int reviewCount;

    public static SongResponseDto from(Song song) {
        SongResponseDto dto = new SongResponseDto();
        dto.setId(song.getId());
        dto.setRatingSongId(song.getId());
        dto.setItunesTrackId(song.getItunesTrackId());
        dto.setTitle(song.getTitle());
        dto.setArtist(song.getArtist());
        dto.setAlbum(song.getAlbum());
        dto.setImageUrl(song.visibleImageUrl());
        dto.setStoreUrl(song.isActive() ? song.getStoreUrl() : null);
        dto.setCatalogStatus(song.getCatalogStatus());
        dto.setGenre(song.getGenre());
        dto.setItunesArtistId(song.getItunesArtistId());
        dto.setItunesCollectionId(song.getItunesCollectionId());
        dto.setReleaseYear(song.getReleaseYear());
        dto.setDurationMs(song.getDurationMs());
        dto.setLikeCount(song.getLikeCount());
        dto.setAverageRating(song.getAverageRating());
        dto.setReviewCount(song.getReviewCount());
        return dto;
    }
}
