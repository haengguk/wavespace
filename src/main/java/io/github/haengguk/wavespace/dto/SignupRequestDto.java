package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.validation.EmailFormat;
import io.github.haengguk.wavespace.validation.LoginIdFormat;
import io.github.haengguk.wavespace.validation.PasswordFormat;
import io.github.haengguk.wavespace.validation.UsernameFormat;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class SignupRequestDto {

    // 이전 가입 화면은 보내지 않으므로 비어 있으면 사용자 이름을 로그인 아이디로 사용
    @LoginIdFormat
    private String loginId;

    @NotBlank(message = "사용자 이름은 필수 입력 값입니다.")
    @UsernameFormat
    private String username;

    @NotBlank(message = "비밀번호는 필수 입력 값입니다.")
    @PasswordFormat
    private String password;

    @NotBlank(message = "이메일은 필수 입력 값입니다.")
    @EmailFormat
    private String email;

    @NotNull(message = "약관에 동의해주세요.")
    @Valid
    private AgreementsDto agreements;

}
