package io.github.haengguk.wavespace.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// fileName은 위키미디어 공용 파일 이름 또는 파일 페이지 주소. focusY는 배경에서만 쓰고 비우면 30
public record AdminArtistMediaRequestDto(
        @NotBlank(message = "위키미디어 파일 이름을 입력해주세요.")
        @Size(max = 600, message = "파일 이름이 너무 깁니다.")
        String fileName,
        @Min(value = 0, message = "초점은 0~100 사이로 입력해주세요.")
        @Max(value = 100, message = "초점은 0~100 사이로 입력해주세요.")
        Integer focusY) {
}
