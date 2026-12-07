package io.github.haengguk.wavespace.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// visitsSince는 가장 이른 방문 기록 날짜. 기록이 비교 기간 전체를 덮지 못하면 방문 회원의 previous는 null
public record AdminStatsOverviewResponseDto(
        LocalDateTime generatedAt,
        AdminStatsRangeDto range,
        LocalDate visitsSince,
        Members members,
        Kpis kpis,
        Reports reports,
        Attention attention) {

    public record Members(long total, long suspended, long withdrawnInRange) {
    }

    public record Kpis(Count signups, Visitors visitors, Reviews reviews, Count posts, Count comments) {
    }

    public record Count(long value, Long previous) {
    }

    // dailyAverage는 기록이 있는 날의 평균, stickiness는 dailyAverage ÷ value(적은 표본이면 null)
    public record Visitors(long value, Long previous, Double dailyAverage, Double stickiness) {
    }

    public record Reviews(long value, Long previous, long withText) {
    }

    // 처리 시간은 대상별 첫 신고부터 처리까지의 중앙값(분)
    public record Reports(long receivedInRange, long handledTargetsInRange, Long medianHandlingMinutes) {
    }

    public record Attention(long pendingReportTargets, LocalDateTime oldestPendingReportAt,
            List<FailingJob> failingJobs) {
    }

    public record FailingJob(String job, int consecutiveFailures) {
    }
}
