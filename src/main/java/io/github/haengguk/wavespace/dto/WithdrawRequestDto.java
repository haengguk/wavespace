package io.github.haengguk.wavespace.dto;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class WithdrawRequestDto {

    // 비밀번호가 없는 소셜 계정은 생략 가능해야 하므로 필수 여부는 서비스에서 판단
    private String currentPassword;
}
