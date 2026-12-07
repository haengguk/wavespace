package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Listen;
import io.github.haengguk.wavespace.repositories.ListenedReview;
import io.github.haengguk.wavespace.models.RatingScale;

import java.math.BigDecimal;
import java.time.LocalDate;

// 다이어리 한 줄. rating·reviewId는 그 사용자의 현재 리뷰이고 리뷰가 없으면 null
public record DiaryEntryResponseDto(
        Long id,
        LocalDate listenedOn,
        boolean relisten,
        MusicTargetResponseDto target,
        BigDecimal rating,
        Long reviewId,
        boolean hasReviewText) {

    public static DiaryEntryResponseDto of(Listen listen, ListenedReview review) {
        return new DiaryEntryResponseDto(listen.getId(), listen.getListenedOn(), listen.isRelisten(),
                ListenResponseDto.targetOf(listen),
                review == null ? null : RatingScale.fromHalf(review.ratingHalf()),
                review == null ? null : review.reviewId(),
                review != null && review.hasText());
    }
}
