package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.AdminAuditLog;
import jakarta.validation.constraints.Size;

// 메모는 선택. 관리 기록에만 남음
public record AdminSessionRevokeRequestDto(
        @Size(max = AdminAuditLog.MAX_NOTE_LENGTH, message = "메모는 500자 이내로 입력해주세요.")
        String note) {
}
