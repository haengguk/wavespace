package io.github.haengguk.wavespace.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

import java.nio.charset.StandardCharsets;

public class PasswordFormatValidator implements ConstraintValidator<PasswordFormat, String> {

    static final int MIN_LENGTH = 8;
    static final int MAX_LENGTH = 72;
    // 관리자 계정은 뚫렸을 때 피해가 커서 더 긴 비밀번호만 허용. scripts/ops/operator-account.sh의 값과 같게 유지
    public static final int ADMIN_MIN_LENGTH = 15;

    public static boolean isLongEnoughForAdmin(String value) {
        return value.codePointCount(0, value.length()) >= ADMIN_MIN_LENGTH;
    }

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isEmpty()) {
            return true;
        }
        // bcrypt는 앞 72바이트만 읽으므로 한글 같은 다바이트 문자는 바이트 수도 함께 제한
        int length = value.codePointCount(0, value.length());
        return length >= MIN_LENGTH && length <= MAX_LENGTH
                && value.getBytes(StandardCharsets.UTF_8).length <= MAX_LENGTH;
    }
}
