package io.github.haengguk.wavespace.dto;

// 비슷한 아티스트 한 명. 평가가 없으면 reviewCount 0, averageRating 0
public record SimilarArtistDto(Long itunesArtistId, String name, ArtistImageDto image, long reviewCount,
        double averageRating) {
}
