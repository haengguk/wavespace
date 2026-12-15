package io.github.haengguk.wavespace.dto;

import java.util.List;

// 앨범 평점 요약과 같은 모양. myReview는 로그인했고 평가를 남겼을 때만 값이 있고, 수정 대화상자가 그대로 씀
public record ArtistRatingSummaryResponseDto(
        Long itunesArtistId,
        long reviewCount,
        long writtenReviewCount,
        double averageRating,
        List<RatingBucketDto> distribution,
        ReviewResponseDto myReview) {
}
