package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReportAction;
import io.github.haengguk.wavespace.models.ReportReason;
import io.github.haengguk.wavespace.models.ReportStatus;
import io.github.haengguk.wavespace.models.ReportTargetType;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

// 대상 하나에 모인 신고 묶음. 접수 목록이면 handling은 null
public record AdminReportGroupResponseDto(
        ReportTargetType targetType,
        Long targetId,
        int reportCount,
        Map<ReportReason, Long> reasons,
        LocalDateTime firstReportedAt,
        ReportStatus status,
        Target target,
        List<Item> reports,
        Handling handling) {

    public record Target(String preview, String title, String path, boolean deleted, Author author) {
    }

    public record Author(Long id, String username, LocalDateTime suspendedUntil) {
    }

    public record UserRef(Long id, String username) {
    }

    public record Item(UserRef reporter, ReportReason reason, String details, LocalDateTime createdAt) {
    }

    public record Handling(UserRef handledBy, LocalDateTime handledAt, ReportAction action, String note) {
    }
}
