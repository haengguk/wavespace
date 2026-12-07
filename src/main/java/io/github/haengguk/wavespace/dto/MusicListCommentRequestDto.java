package io.github.haengguk.wavespace.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record MusicListCommentRequestDto(
        @NotBlank(message = "내용을 입력해주세요.")
        @Size(max = 500, message = "댓글은 500자 이내로 입력해주세요.")
        String comment) {
}
