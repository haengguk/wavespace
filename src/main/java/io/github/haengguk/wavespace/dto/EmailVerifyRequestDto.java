package io.github.haengguk.wavespace.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class EmailVerifyRequestDto {

    @NotBlank(message = "인증 링크가 올바르지 않습니다.")
    @Size(max = 200, message = "인증 링크가 올바르지 않습니다.")
    private String token;
}
