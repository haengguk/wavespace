package io.github.haengguk.wavespace.dto;

import java.time.LocalDate;

// 통계 기간. to가 오늘이고 오늘은 지금까지의 부분 값. 비교 기간은 previousFrom부터 from 전날까지
public record AdminStatsRangeDto(int days, LocalDate from, LocalDate to, LocalDate previousFrom) {
}
