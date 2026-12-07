package io.github.haengguk.wavespace.dto;

import java.util.List;

// page는 0부터
public record ConcertPageResponseDto(
        List<ConcertSummaryResponseDto> items,
        int page,
        int size,
        long totalElements,
        int totalPages) {
}
