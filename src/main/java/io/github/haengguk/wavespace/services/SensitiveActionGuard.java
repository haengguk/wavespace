package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

// 비밀번호 변경·이메일 변경·탈퇴처럼 액세스 토큰만으로는 허용하지 않는 작업의 본인 확인.
// 비밀번호가 있으면 현재 비밀번호(세 작업이 사용자별 실패 한도를 함께 씀), 없으면 최근의 소셜 재인증
@Component
public class SensitiveActionGuard {

    static final String MISSING_PASSWORD_MESSAGE = "현재 비밀번호를 입력해주세요.";
    static final String WRONG_PASSWORD_MESSAGE = "현재 비밀번호가 일치하지 않습니다.";
    static final String REAUTH_REQUIRED_MESSAGE = "본인 확인이 필요해요. 연결된 계정으로 다시 로그인해 주세요.";

    private final PasswordEncoder passwordEncoder;
    private final RateLimiter rateLimiter;
    private final RecentAuthStore recentAuthStore;

    public SensitiveActionGuard(PasswordEncoder passwordEncoder, RateLimiter rateLimiter,
            RecentAuthStore recentAuthStore) {
        this.passwordEncoder = passwordEncoder;
        this.rateLimiter = rateLimiter;
        this.recentAuthStore = recentAuthStore;
    }

    public void confirm(User user, String currentPassword) {
        if (user.hasPassword()) {
            confirmPassword(user, currentPassword);
        } else {
            confirmRecentReauth(user.getId());
        }
    }

    private void confirmPassword(User user, String currentPassword) {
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

    // 재인증 한 번에 작업 한 번. 작업이 중간에 실패하면 다시 확인받지 않도록 커밋된 뒤에만 소진
    private void confirmRecentReauth(Long userId) {
        if (!recentAuthStore.isRecent(userId)) {
            throw new BusinessException(ErrorCode.REAUTH_REQUIRED, REAUTH_REQUIRED_MESSAGE);
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    recentAuthStore.consume(userId);
                }
            });
        } else {
            recentAuthStore.consume(userId);
        }
    }
}
