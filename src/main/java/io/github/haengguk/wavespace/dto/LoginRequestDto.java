package io.github.haengguk.wavespace.dto;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class LoginRequestDto {

    // 횟수 제한 키로 쓰이므로 길이를 제한. 기존 계정이 있어 형식 규칙은 걸지 않음. 이전 로그인 화면의 요청 키도 받음
    @JsonAlias("username")
    @NotBlank(message = "아이디를 입력해주세요.")
    @Size(max = 254, message = "아이디 또는 비밀번호가 올바르지 않습니다.")
    private String loginId;

    @NotBlank(message = "비밀번호를 입력해주세요.")
    @Size(max = 1000, message = "아이디 또는 비밀번호가 올바르지 않습니다.")
    private String password;
}
