package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.SignupMethod;
import io.github.haengguk.wavespace.models.UserRole;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// page는 0부터. visits는 행마다 붙는 최근 방문 칸의 기간
public record AdminUserPageResponseDto(
        List<Row> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        VisitWindow visits) {

    // from~to(오늘 포함 30일). since는 서비스 전체 방문 기록이 시작된 날, 그보다 앞선 칸은 기록 전
    public record VisitWindow(LocalDate from, LocalDate to, LocalDate since) {
    }

    // suspendedUntil은 지금 정지 중일 때만. 탈퇴 회원의 username은 deleted-{id}, avatarPath는 null
    public record Row(
            Long id,
            String username,
            String avatarPath,
            UserRole role,
            AdminUserStatus status,
            LocalDateTime createdAt,
            SignupMethod signupMethod,
            LocalDate lastVisitDate,
            long reviewCount,
            long postCount,
            long reportsReceived,
            LocalDateTime suspendedUntil,
            List<LocalDate> recentVisits) {
    }
}
