package io.github.haengguk.wavespace.dto;

import java.util.List;

// reviewCount·writtenReviewCount 기준은 곡 평점 요약과 같음
public record AlbumRatingSummaryResponseDto(
        Long itunesCollectionId,
        long reviewCount,
        long writtenReviewCount,
        double averageRating,
        List<RatingBucketDto> distribution) {
}
