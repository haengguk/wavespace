package io.github.haengguk.wavespace.dto;

import java.util.List;

// page는 0부터
public record MemberPageResponseDto(
        List<MemberResponseDto> items,
        int page,
        int size,
        long totalElements,
        int totalPages) {
}
