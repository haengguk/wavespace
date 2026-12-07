package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Report;
import io.github.haengguk.wavespace.models.ReportReason;
import io.github.haengguk.wavespace.models.ReportStatus;
import io.github.haengguk.wavespace.models.ReportTargetType;

import java.time.LocalDateTime;

public record ReportResponseDto(
        Long id,
        ReportTargetType targetType,
        Long targetId,
        ReportReason reason,
        ReportStatus status,
        LocalDateTime createdAt) {

    public static ReportResponseDto from(Report report) {
        return new ReportResponseDto(report.getId(), report.getTargetType(), report.getTargetId(),
                report.getReason(), report.getStatus(), report.getCreatedAt());
    }
}
