package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

// 비밀번호 변경·이메일 변경·탈퇴처럼 액세스 토큰만으로는 허용하지 않는 작업의 본인 확인.
// 세 작업이 사용자별 실패 한도를 함께 써서 토큰이 새어도 현재 비밀번호를 대입해 볼 수 있는 횟수 제한
@Component
public class SensitiveActionGuard {

    static final String MISSING_PASSWORD_MESSAGE = "현재 비밀번호를 입력해주세요.";
    static final String WRONG_PASSWORD_MESSAGE = "현재 비밀번호가 일치하지 않습니다.";

    private final PasswordEncoder passwordEncoder;
    private final RateLimiter rateLimiter;

    public SensitiveActionGuard(PasswordEncoder passwordEncoder, RateLimiter rateLimiter) {
        this.passwordEncoder = passwordEncoder;
        this.rateLimiter = rateLimiter;
    }

    public void confirm(User user, String currentPassword) {
        // 비밀번호가 없는 소셜 계정은 확인할 비밀번호가 없어 생략
        if (!user.hasPassword()) {
            return;
        }
        String key = String.valueOf(user.getId());
        // 한도에 걸린 동안은 맞는 비밀번호도 확인하지 않아 대입 도중 정답 여부가 드러나지 않음
        rateLimiter.assertNotExceeded(RateLimitRule.PASSWORD_CONFIRM_USER, key);
        if (currentPassword == null || currentPassword.isEmpty()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, MISSING_PASSWORD_MESSAGE);
        }
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            // 메모리 카운터라 호출한 트랜잭션이 롤백돼도 실패 횟수는 남음
            rateLimiter.record(RateLimitRule.PASSWORD_CONFIRM_USER, key);
            throw new BusinessException(ErrorCode.BAD_REQUEST, WRONG_PASSWORD_MESSAGE);
        }
        rateLimiter.reset(RateLimitRule.PASSWORD_CONFIRM_USER, key);
    }
}
