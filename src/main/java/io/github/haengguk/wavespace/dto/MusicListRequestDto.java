package io.github.haengguk.wavespace.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

// ranked·private·pinned가 null이면 생성은 false, 수정은 기존 값 유지
public record MusicListRequestDto(
        @NotBlank(message = "제목을 입력해주세요.")
        @Size(max = 100, message = "제목은 100자 이내로 입력해주세요.")
        String title,

        @Size(max = 1000, message = "설명은 1000자 이내로 입력해주세요.")
        String description,

        Boolean ranked,

        @JsonProperty("private")
        Boolean isPrivate,

        Boolean pinned) {
}
