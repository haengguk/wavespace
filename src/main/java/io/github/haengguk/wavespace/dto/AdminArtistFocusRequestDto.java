package io.github.haengguk.wavespace.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

// 배경 사진은 그대로 두고 세로 초점만 바꿈
public record AdminArtistFocusRequestDto(
        @NotNull(message = "초점을 입력해주세요.")
        @Min(value = 0, message = "초점은 0~100 사이로 입력해주세요.")
        @Max(value = 100, message = "초점은 0~100 사이로 입력해주세요.")
        Integer focusY) {
}
