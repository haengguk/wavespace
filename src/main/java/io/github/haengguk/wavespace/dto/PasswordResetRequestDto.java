package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.validation.EmailFormat;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class PasswordResetRequestDto {

    @NotBlank(message = "이메일은 필수 입력 값입니다.")
    @EmailFormat
    private String email;
}
