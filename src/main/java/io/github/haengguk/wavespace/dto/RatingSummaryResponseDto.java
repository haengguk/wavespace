package io.github.haengguk.wavespace.dto;

import java.util.List;

// reviewCount는 별점만 남긴 평가까지 센 수, writtenReviewCount는 그중 글 있는 리뷰 수
public record RatingSummaryResponseDto(
        Long songId,
        long reviewCount,
        long writtenReviewCount,
        double averageRating,
        List<RatingBucketDto> distribution) {
}
