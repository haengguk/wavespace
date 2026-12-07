package io.github.haengguk.wavespace.dto;

import java.util.List;

public record AlbumRatingSummaryResponseDto(
        Long itunesCollectionId,
        long reviewCount,
        double averageRating,
        List<RatingBucketDto> distribution) {
}
