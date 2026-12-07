package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.RatingBucketDto;
import io.github.haengguk.wavespace.models.RatingScale;
import io.github.haengguk.wavespace.repositories.RatingCount;

import java.util.ArrayList;
import java.util.List;

// 곡 평점 요약과 내 평점 통계가 같은 집계 규칙을 쓰도록 모음
record RatingDistribution(List<RatingBucketDto> buckets, long total, double average) {

    private static final int MIN_HALF = 1;
    private static final int MAX_HALF = 10;

    // 0.5점~5.0점 10칸을 항상 오름차순으로 채움
    static RatingDistribution from(List<RatingCount> rows) {
        long[] counts = new long[MAX_HALF + 1];
        rows.forEach(row -> counts[row.ratingHalf()] = row.count());

        List<RatingBucketDto> buckets = new ArrayList<>();
        long total = 0;
        long halfSum = 0;
        for (int half = MIN_HALF; half <= MAX_HALF; half++) {
            buckets.add(new RatingBucketDto(RatingScale.fromHalf(half), counts[half]));
            total += counts[half];
            halfSum += half * counts[half];
        }
        double average = total == 0 ? 0.0 : Math.round((double) halfSum / total / 2 * 10.0) / 10.0;
        return new RatingDistribution(buckets, total, average);
    }
}
