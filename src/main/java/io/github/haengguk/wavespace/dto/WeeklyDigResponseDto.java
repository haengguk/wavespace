package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.WeeklyDigStatus;

import java.time.LocalDate;
import java.util.List;

// 이번 주 디깅 묶음. cards는 남은 곡 가운데 미리듣기가 있는 곡이고 items는 묶음의 모든 곡과 상태.
// NONE이면 나머지 필드는 null이고, reason이 NOT_ENOUGH면 후보가 모자라 만들지 않은 경우
public record WeeklyDigResponseDto(
        WeeklyDigStatus status,
        String reason,
        LocalDate weekStart,
        Integer total,
        Integer saved,
        Integer rated,
        Integer skipped,
        List<DigCardDto> cards,
        List<WeeklyDigItemDto> items,
        Previous previous) {

    public static final String NOT_ENOUGH = "NOT_ENOUGH";

    // 지난주 묶음의 집계. 지난주 묶음이 없으면 previous는 null
    public record Previous(LocalDate weekStart, int total, int saved, int rated) {
    }

    public static WeeklyDigResponseDto none() {
        return new WeeklyDigResponseDto(WeeklyDigStatus.NONE, null, null, null, null, null, null, null, null, null);
    }

    public static WeeklyDigResponseDto notEnough() {
        return new WeeklyDigResponseDto(WeeklyDigStatus.NONE, NOT_ENOUGH, null, null, null, null, null, null, null,
                null);
    }
}
