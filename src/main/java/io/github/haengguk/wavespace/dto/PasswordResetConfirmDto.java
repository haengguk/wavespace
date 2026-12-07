package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.validation.PasswordFormat;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class PasswordResetConfirmDto {

    @NotBlank(message = "재설정 링크가 올바르지 않습니다.")
    @Size(max = 200, message = "재설정 링크가 올바르지 않습니다.")
    private String token;

    @NotBlank(message = "새 비밀번호를 입력해주세요.")
    @PasswordFormat
    private String newPassword;
}
