package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.exceptions.RateLimitExceededException;
import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.security.RateLimiter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SensitiveActionGuardTests {

    private static final String PASSWORD = "right-password-1";

    // 해시 비교 비용을 줄이려 최소 강도 사용
    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);
    private SensitiveActionGuard guard;
    private RecentAuthStore recentAuthStore;
    private User user;

    @BeforeEach
    void setUp() {
        recentAuthStore = new RecentAuthStore();
        guard = new SensitiveActionGuard(passwordEncoder, new RateLimiter(), recentAuthStore);
        user = passwordUser(1L);
    }

    @Test
    void 현재_비밀번호가_맞으면_통과한다() {
        assertThatCode(() -> guard.confirm(user, PASSWORD)).doesNotThrowAnyException();
    }

    @Test
    void 비어_있거나_틀리면_400이다() {
        assertThatThrownBy(() -> guard.confirm(user, ""))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.BAD_REQUEST)
                .hasMessage(SensitiveActionGuard.MISSING_PASSWORD_MESSAGE);
        assertThatThrownBy(() -> guard.confirm(user, "wrong-password-1"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.BAD_REQUEST)
                .hasMessage(SensitiveActionGuard.WRONG_PASSWORD_MESSAGE);
    }

    @Test
    void 다섯_번_틀리면_맞는_비밀번호도_429로_막는다() {
        failFiveTimes(user);

        assertThatThrownBy(() -> guard.confirm(user, PASSWORD)).isInstanceOf(RateLimitExceededException.class);
    }

    @Test
    void 맞으면_실패_횟수가_초기화된다() {
        for (int attempt = 0; attempt < 4; attempt++) {
            assertThatThrownBy(() -> guard.confirm(user, "wrong-password-1")).isInstanceOf(BusinessException.class);
        }
        guard.confirm(user, PASSWORD);

        for (int attempt = 0; attempt < 4; attempt++) {
            assertThatThrownBy(() -> guard.confirm(user, "wrong-password-1"))
                    .isNotInstanceOf(RateLimitExceededException.class);
        }
        assertThatCode(() -> guard.confirm(user, PASSWORD)).doesNotThrowAnyException();
    }

    @Test
    void 한도는_회원마다_따로_센다() {
        failFiveTimes(user);

        assertThatCode(() -> guard.confirm(passwordUser(2L), PASSWORD)).doesNotThrowAnyException();
    }

    @Test
    void 비밀번호가_없는_소셜_계정은_최근_재인증이_없으면_403이다() {
        User social = socialUser(3L);

        assertThatThrownBy(() -> guard.confirm(social, "anything"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.REAUTH_REQUIRED)
                .hasMessage(SensitiveActionGuard.REAUTH_REQUIRED_MESSAGE);
    }

    @Test
    void 재인증_한_번으로_작업_한_번만_통과한다() {
        User social = socialUser(3L);
        recentAuthStore.mark(3L);

        assertThatCode(() -> guard.confirm(social, null)).doesNotThrowAnyException();
        assertThatThrownBy(() -> guard.confirm(social, null))
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.REAUTH_REQUIRED);
    }

    @Test
    void 트랜잭션_안에서는_커밋된_뒤에만_재인증을_소진한다() {
        User social = socialUser(3L);
        recentAuthStore.mark(3L);
        TransactionSynchronizationManager.initSynchronization();
        try {
            guard.confirm(social, null);
            assertThat(recentAuthStore.isRecent(3L)).as("커밋 전").isTrue();

            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
            assertThat(recentAuthStore.isRecent(3L)).as("커밋 후").isFalse();
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void 재인증은_다른_회원의_확인을_대신하지_못한다() {
        recentAuthStore.mark(3L);

        assertThatThrownBy(() -> guard.confirm(socialUser(4L), null))
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.REAUTH_REQUIRED);
    }

    private void failFiveTimes(User target) {
        for (int attempt = 0; attempt < 5; attempt++) {
            assertThatThrownBy(() -> guard.confirm(target, "wrong-password-1"))
                    .isInstanceOf(BusinessException.class)
                    .isNotInstanceOf(RateLimitExceededException.class);
        }
    }

    private static User socialUser(Long id) {
        User social = User.socialSignup("social" + id, SocialProvider.GOOGLE);
        social.setId(id);
        return social;
    }

    private User passwordUser(Long id) {
        User created = new User("listener" + id, passwordEncoder.encode(PASSWORD));
        created.setId(id);
        return created;
    }
}
