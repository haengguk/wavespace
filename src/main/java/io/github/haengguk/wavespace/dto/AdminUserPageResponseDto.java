package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.SignupMethod;
import io.github.haengguk.wavespace.models.UserRole;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// page는 0부터
public record AdminUserPageResponseDto(
        List<Row> items,
        int page,
        int size,
        long totalElements,
        int totalPages) {

    // suspendedUntil은 지금 정지 중일 때만. 탈퇴 회원의 username은 deleted-{id}
    public record Row(
            Long id,
            String username,
            UserRole role,
            AdminUserStatus status,
            LocalDateTime createdAt,
            SignupMethod signupMethod,
            LocalDate lastVisitDate,
            long reviewCount,
            long postCount,
            long reportsReceived,
            LocalDateTime suspendedUntil) {
    }
}
