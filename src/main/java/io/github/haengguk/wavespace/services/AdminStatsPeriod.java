package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.Set;

// 오늘로 끝나는 days일 기간. 오늘은 지금까지의 부분 값이고 비교 기간은 바로 앞의 같은 길이
public record AdminStatsPeriod(int days, LocalDate from, LocalDate to) {

    static final Set<Integer> ALLOWED_DAYS = Set.of(7, 30, 90);
    // 90일은 점이 너무 많아 주 단위로 묶음
    private static final int WEEKLY_FROM_DAYS = 90;

    static void validate(int days) {
        if (!ALLOWED_DAYS.contains(days)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "기간은 7일, 30일, 90일 중에서 선택해주세요.");
        }
    }

    static AdminStatsPeriod endingOn(LocalDate today, int days) {
        validate(days);
        return new AdminStatsPeriod(days, today.minusDays(days - 1L), today);
    }

    AdminStatsPeriod previous() {
        return new AdminStatsPeriod(days, from.minusDays(days), from.minusDays(1));
    }

    LocalDateTime start() {
        return from.atStartOfDay();
    }

    // 끝 날짜 다음 날 0시. 반열린 구간으로 비교
    LocalDateTime end() {
        return to.plusDays(1).atStartOfDay();
    }

    boolean weekly() {
        return days >= WEEKLY_FROM_DAYS;
    }

    static LocalDate weekStart(LocalDate date) {
        return date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }
}
