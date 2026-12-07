package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReportAction;
import io.github.haengguk.wavespace.models.ReportTargetType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

// suspend가 null이면 작성자를 정지하지 않음
public record AdminReportActionRequestDto(
        @NotNull(message = "대상 종류를 지정해주세요.")
        ReportTargetType targetType,

        @NotNull(message = "대상을 지정해주세요.")
        Long targetId,

        @NotNull(message = "처리 방법을 선택해주세요.")
        ReportAction action,

        @Size(max = 500, message = "메모는 500자 이내로 입력해주세요.")
        String note,

        @Valid
        SuspensionRequestDto suspend) {
}
