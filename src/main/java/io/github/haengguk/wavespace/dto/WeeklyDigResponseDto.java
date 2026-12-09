package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.WeeklyDigStatus;

import java.time.LocalDate;

// 주간 디깅 묶음. NONE이면 나머지 필드는 null이고, reason이 NOT_ENOUGH면 후보가 모자라 만들지 않은 경우
public record WeeklyDigResponseDto(
        WeeklyDigStatus status,
        String reason,
        LocalDate weekStart,
        Integer total) {

    public static final String NOT_ENOUGH = "NOT_ENOUGH";

    public static WeeklyDigResponseDto ready(LocalDate weekStart, int total) {
        return new WeeklyDigResponseDto(WeeklyDigStatus.READY, null, weekStart, total);
    }

    public static WeeklyDigResponseDto notEnough() {
        return new WeeklyDigResponseDto(WeeklyDigStatus.NONE, NOT_ENOUGH, null, null);
    }
}
