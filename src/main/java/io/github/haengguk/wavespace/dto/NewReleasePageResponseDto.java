package io.github.haengguk.wavespace.dto;

import java.time.LocalDate;
import java.util.List;

// page는 0부터. sort·type은 적용된 코드, from·to는 발매일 범위(한국 시간 기준, 양끝 포함)
public record NewReleasePageResponseDto(
        List<NewReleaseItemResponseDto> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        String sort,
        String type,
        LocalDate from,
        LocalDate to) {
}
