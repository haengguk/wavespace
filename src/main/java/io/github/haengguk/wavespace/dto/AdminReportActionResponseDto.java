package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReportStatus;

import java.time.LocalDateTime;

// authorSuspendedUntil은 이번 처리에서 정지했을 때만 채움
public record AdminReportActionResponseDto(int handledReports, ReportStatus status, LocalDateTime authorSuspendedUntil) {
}
