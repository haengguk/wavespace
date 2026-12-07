package io.github.haengguk.wavespace.dto;

import java.util.List;

public record AdminReportPageResponseDto(
        List<AdminReportGroupResponseDto> items,
        int page,
        int size,
        long totalElements,
        int totalPages) {
}
