package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.User;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// days는 7 또는 30, null이면 무기한. 허용 값 검사는 서비스 계층
public record SuspensionRequestDto(
        Integer days,

        @NotBlank(message = "정지 사유를 입력해주세요.")
        @Size(max = User.MAX_SUSPENSION_REASON_LENGTH, message = "정지 사유는 500자 이내로 입력해주세요.")
        String reason) {
}
