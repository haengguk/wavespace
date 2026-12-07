package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.validation.EmailFormat;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class EmailChangeRequestDto {

    @NotBlank(message = "이메일은 필수 입력 값입니다.")
    @EmailFormat
    private String email;

    // 비밀번호가 없는 소셜 계정은 생략 가능해야 하므로 필수 여부는 서비스에서 판단
    private String currentPassword;
}
