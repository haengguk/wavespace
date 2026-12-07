package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.AdminAuditLog;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// 사유는 필수. 관리 기록에만 남고 회원에게는 보이지 않음
public record AdminAvatarRemoveRequestDto(
        @NotBlank(message = "삭제 사유를 입력해주세요.")
        @Size(max = AdminAuditLog.MAX_NOTE_LENGTH, message = "삭제 사유는 500자 이내로 입력해주세요.")
        String reason) {
}
