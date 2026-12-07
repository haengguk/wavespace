package io.github.haengguk.wavespace.dto;

import java.util.List;

public record MyRatingStatsResponseDto(
        long count,
        double average,
        List<RatingBucketDto> distribution) {
}
