package io.github.haengguk.wavespace.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// 7·30일은 DAY, 90일은 WEEK(월요일 시작, 첫 주는 기간 시작 전 날짜가 라벨일 수 있음). 0인 버킷도 점으로 보냄
public record AdminStatsTrendsResponseDto(
        LocalDateTime generatedAt,
        AdminStatsRangeDto range,
        Unit unit,
        LocalDate visitsSince,
        Series series) {

    public enum Unit {
        DAY,
        WEEK
    }

    public record Series(
            List<Point> signups,
            List<Point> visitors,
            List<Point> reviews,
            List<Point> posts,
            List<Point> comments,
            List<Point> lists,
            List<Point> listens,
            List<Point> follows) {
    }

    // 방문 회원은 기록 시작 전 버킷의 value가 null(0과 구분)
    public record Point(LocalDate date, Long value) {
    }
}
