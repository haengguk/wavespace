package io.github.haengguk.wavespace.dto;

// 차트 순서의 앨범. 앨범 행이 있으면 albumId와 통계가 채워지고, 없으면 null과 0
public record PopularAlbumResponseDto(
        int rank,
        Long albumId,
        Long itunesCollectionId,
        String title,
        String artist,
        String imageUrl,
        String storeUrl,
        int reviewCount,
        double averageRating) {
}
