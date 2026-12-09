package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.WeeklyDigStatus;

import java.time.LocalDate;

// 홈 사이드바용 요약. DB만 읽어 remaining에 미리듣기 여부는 반영하지 않음. NONE이면 나머지 필드는 null
public record WeeklyDigSummaryDto(
        WeeklyDigStatus status,
        LocalDate weekStart,
        Integer total,
        Integer remaining,
        Integer saved,
        Integer rated) {

    public static WeeklyDigSummaryDto none() {
        return new WeeklyDigSummaryDto(WeeklyDigStatus.NONE, null, null, null, null, null);
    }
}
