package io.github.haengguk.wavespace.validation;

import io.github.haengguk.wavespace.models.User;

import java.util.Locale;
import java.util.regex.Pattern;

public final class EmailAddresses {

    // 메일 헤더와 JSON 본문에 그대로 쓰이므로 공백·제어문자·비ASCII를 받지 않는 보수적인 형태
    private static final Pattern FORMAT = Pattern.compile(
            "[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+");

    private EmailAddresses() {
    }

    public static boolean isValid(String value) {
        return value != null && value.length() <= User.MAX_EMAIL_LENGTH && FORMAT.matcher(value).matches();
    }

    // 대소문자만 다른 주소를 같은 주소로 비교하도록 소문자로 저장
    public static String normalize(String value) {
        return value == null ? null : value.trim().toLowerCase(Locale.ROOT);
    }
}
