package io.github.haengguk.wavespace.security;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.User;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

// 로그인·갱신에서 정지 계정에 돌려주는 403과 문구. 저장 시각은 서비스 시간대(한국 시간) 기준
public final class AccountSuspensions {

    private static final DateTimeFormatter UNTIL_FORMAT =
            DateTimeFormatter.ofPattern("yyyy년 M월 d일 HH:mm", Locale.KOREAN);

    private AccountSuspensions() {
    }

    public static String message(LocalDateTime until) {
        if (!until.isBefore(User.INDEFINITE_SUSPENSION)) {
            return "이용이 무기한 정지된 계정입니다.";
        }
        return UNTIL_FORMAT.format(until) + "까지 이용이 정지된 계정입니다.";
    }

    public static BusinessException exception(User user) {
        return new BusinessException(ErrorCode.ACCOUNT_SUSPENDED, message(user.getSuspendedUntil()));
    }
}
