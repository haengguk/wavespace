package io.github.haengguk.wavespace.security;

import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.exceptions.RateLimitExceededException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RateLimiterTests {

    private static final RateLimitRule RULE = RateLimitRule.SIGNUP_IP;

    private final AtomicLong nanos = new AtomicLong();
    private RateLimiter limiter;

    @BeforeEach
    void setUp() {
        limiter = new RateLimiter(nanos::get);
    }

    @Test
    void 한도까지는_통과하고_넘으면_429_예외를_던진다() {
        for (int attempt = 0; attempt < RULE.limit(); attempt++) {
            limiter.consume(RULE, "ip");
        }

        assertThatThrownBy(() -> limiter.consume(RULE, "ip"))
                .isInstanceOfSatisfying(RateLimitExceededException.class, e -> {
                    assertThat(e.getErrorCode()).isEqualTo(ErrorCode.TOO_MANY_REQUESTS);
                    assertThat(e.getErrorCode().getStatus().value()).isEqualTo(429);
                });
    }

    @Test
    void 창이_지나면_카운터가_새로_시작한다() {
        for (int attempt = 0; attempt < RULE.limit(); attempt++) {
            limiter.consume(RULE, "ip");
        }

        advance(RULE.window().plusSeconds(1));

        assertThatCode(() -> limiter.consume(RULE, "ip")).doesNotThrowAnyException();
    }

    @Test
    void 창은_첫_시도부터_계산하고_이후_시도로_늘어나지_않는다() {
        limiter.consume(RULE, "ip");
        advance(RULE.window().minusMinutes(1));
        for (int attempt = 1; attempt < RULE.limit(); attempt++) {
            limiter.consume(RULE, "ip");
        }
        assertThatThrownBy(() -> limiter.consume(RULE, "ip")).isInstanceOf(RateLimitExceededException.class);

        advance(Duration.ofMinutes(2));

        assertThatCode(() -> limiter.consume(RULE, "ip")).doesNotThrowAnyException();
    }

    @Test
    void 남은_시간을_Retry_After_초로_알려_준다() {
        for (int attempt = 0; attempt < RULE.limit(); attempt++) {
            limiter.consume(RULE, "ip");
        }
        advance(Duration.ofMinutes(20));

        assertThatThrownBy(() -> limiter.consume(RULE, "ip"))
                .isInstanceOfSatisfying(RateLimitExceededException.class,
                        e -> assertThat(e.getRetryAfterSeconds()).isBetween(39L * 60, 40L * 60 + 1));
    }

    @Test
    void 키와_규칙은_서로_독립이다() {
        for (int attempt = 0; attempt < RULE.limit(); attempt++) {
            limiter.consume(RULE, "ip-a");
        }

        assertThatCode(() -> limiter.consume(RULE, "ip-b")).doesNotThrowAnyException();
        assertThatCode(() -> limiter.consume(RateLimitRule.REFRESH_IP, "ip-a")).doesNotThrowAnyException();
    }

    @Test
    void 실패_횟수_규칙은_세지_않고_확인만_하며_한도에_도달하면_막는다() {
        RateLimitRule rule = RateLimitRule.LOGIN_FAILURE_ACCOUNT;
        for (int attempt = 0; attempt < rule.limit() - 1; attempt++) {
            limiter.assertNotExceeded(rule, "account");
            limiter.record(rule, "account");
        }
        assertThatCode(() -> limiter.assertNotExceeded(rule, "account")).doesNotThrowAnyException();

        limiter.record(rule, "account");

        assertThatThrownBy(() -> limiter.assertNotExceeded(rule, "account")).isInstanceOf(RateLimitExceededException.class);
    }

    @Test
    void reset하면_다시_시도할_수_있다() {
        RateLimitRule rule = RateLimitRule.LOGIN_FAILURE_ACCOUNT;
        for (int attempt = 0; attempt < rule.limit(); attempt++) {
            limiter.record(rule, "account");
        }

        limiter.reset(rule, "account");

        assertThatCode(() -> limiter.assertNotExceeded(rule, "account")).doesNotThrowAnyException();
    }

    @Test
    void 규칙은_문서의_한도와_창_길이를_따른다() {
        assertThat(RateLimitRule.LOGIN_ATTEMPT_IP.limit()).isEqualTo(20);
        assertThat(RateLimitRule.LOGIN_ATTEMPT_IP.window()).isEqualTo(Duration.ofMinutes(10));
        assertThat(RateLimitRule.LOGIN_FAILURE_ACCOUNT.limit()).isEqualTo(5);
        assertThat(RateLimitRule.LOGIN_FAILURE_ACCOUNT.window()).isEqualTo(Duration.ofMinutes(15));
        assertThat(RateLimitRule.SIGNUP_IP.limit()).isEqualTo(5);
        assertThat(RateLimitRule.SIGNUP_IP.window()).isEqualTo(Duration.ofHours(1));
        assertThat(RateLimitRule.REFRESH_IP.limit()).isEqualTo(60);
        assertThat(RateLimitRule.REFRESH_IP.window()).isEqualTo(Duration.ofMinutes(1));
    }

    private void advance(Duration duration) {
        nanos.addAndGet(duration.toNanos());
    }
}
