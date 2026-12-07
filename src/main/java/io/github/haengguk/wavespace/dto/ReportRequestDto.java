package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReportReason;
import io.github.haengguk.wavespace.models.ReportTargetType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ReportRequestDto(
        @NotNull(message = "신고 대상 종류를 선택해주세요.")
        ReportTargetType targetType,

        @NotNull(message = "신고 대상을 지정해주세요.")
        Long targetId,

        @NotNull(message = "신고 사유를 선택해주세요.")
        ReportReason reason,

        @Size(max = 1000, message = "상세 내용은 1000자 이내로 입력해주세요.")
        String details) {
}
