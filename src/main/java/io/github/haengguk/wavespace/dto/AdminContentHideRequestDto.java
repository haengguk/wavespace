package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReportTargetType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AdminContentHideRequestDto(
        @NotNull(message = "대상 종류를 지정해주세요.")
        ReportTargetType targetType,

        @NotNull(message = "대상을 지정해주세요.")
        Long targetId,

        @Size(max = 500, message = "메모는 500자 이내로 입력해주세요.")
        String note) {
}
