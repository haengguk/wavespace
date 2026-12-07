package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.models.AdminAuditTargetType;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

// nextCursor는 다음 요청의 before, 더 없으면 null. admins는 첫 페이지에만(기록을 남긴 관리자, 관리자 필터 선택지)
public record AdminAuditPageResponseDto(
        List<Item> items,
        Long nextCursor,
        List<UserRef> admins) {

    public record Item(
            Long id,
            LocalDateTime createdAt,
            UserRef admin,
            AdminAuditAction action,
            Target target,
            UserRef subjectUser,
            String note,
            Map<String, Object> details) {
    }

    // 삭제된 대상도 path는 남기고 deleted로 구분. 행이 아예 없으면 path·label이 null
    public record Target(
            AdminAuditTargetType type,
            Long id,
            String path,
            String label,
            boolean deleted) {
    }

    public record UserRef(Long id, String username) {
    }
}
