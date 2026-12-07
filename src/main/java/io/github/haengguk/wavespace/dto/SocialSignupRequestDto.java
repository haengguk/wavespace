package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.validation.UsernameFormat;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class SocialSignupRequestDto {

    @NotBlank(message = "사용자 이름은 필수 입력 값입니다.")
    @UsernameFormat
    private String username;

    @NotNull(message = "약관에 동의해주세요.")
    @Valid
    private AgreementsDto agreements;
}
