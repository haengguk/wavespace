package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.validation.UsernameFormat;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UsernameChangeRequestDto {

    @NotBlank(message = "닉네임은 필수 입력 값입니다.")
    @UsernameFormat
    private String username;
}
