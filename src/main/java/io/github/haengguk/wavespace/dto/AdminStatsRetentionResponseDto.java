package io.github.haengguk.wavespace.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// 가입 주(월요일) 다음 k주(1~7)에 한 번이라도 방문한 가입자. 가입한 주(0주)는 보내지 않고,
// 아직 시작하지 않은 주와 방문 기록 시작 전에 끝난 주는 셀에서 뺌
public record AdminStatsRetentionResponseDto(
        LocalDateTime generatedAt,
        int weeks,
        LocalDate visitsSince,
        List<Cohort> cohorts) {

    public record Cohort(LocalDate week, long size, List<Cell> cells) {
    }

    public record Cell(int k, long returned, Double ratio) {
    }
}
