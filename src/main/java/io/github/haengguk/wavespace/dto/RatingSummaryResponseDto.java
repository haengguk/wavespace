package io.github.haengguk.wavespace.dto;

import java.util.List;

public record RatingSummaryResponseDto(
        Long songId,
        long reviewCount,
        double averageRating,
        List<RatingBucketDto> distribution) {
}
