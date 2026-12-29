package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Count;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Point;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Unit;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// 관리자 콘텐츠 탭. 리뷰·리스트는 지워지지 않은 것만. 공개 리스트는 기간과 상관없이 지금 남은 리스트 기준
public record AdminStatsContentResponseDto(
        LocalDateTime generatedAt,
        AdminStatsRangeDto range,
        Unit unit,
        AdminStatsShareDto textReviews,
        Rating rating,
        Count reviewLikes,
        AdminStatsShareDto publicLists,
        Hidden hidden,
        List<RatingPoint> ratingTrend,
        List<Point> likes,
        ReviewFlow reviewFlow) {

    // 별점 평균(0.5~5), 기간 안에 쓴 지워지지 않은 리뷰. overall은 서비스 전체 평균(추이의 기준선)
    public record Rating(Double average, Double previous, long rated, Double overall) {
    }

    // 버킷 안에 리뷰가 없으면 average는 null(0점과 구분)
    public record RatingPoint(LocalDate date, Double average, long rated) {
    }

    // 기간 안 숨긴 대상 수와 같은 기간 새로 쓴 수(리뷰·글·댓글 3종·리스트, 지금 지워진 것 포함)
    public record Hidden(long hidden, long created) {
    }

    // start + created - deleted - hidden = end. deleted는 작성자가 지운 것, hidden은 관리자가 숨긴 것
    public record ReviewFlow(long start, long created, long deleted, long hidden, long end) {
    }
}
