package io.github.haengguk.wavespace.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

import java.util.regex.Pattern;

public class LoginIdFormatValidator implements ConstraintValidator<LoginIdFormat, String> {

    // 로그인 칸의 입력기 전환 실수와 사용자 이름과의 혼동을 줄이기 위해 한글·대문자 제외
    private static final Pattern LOGIN_ID = Pattern.compile("[a-z0-9_]{4,30}");

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        return value == null || value.isBlank() || LOGIN_ID.matcher(value).matches();
    }
}
