package io.github.haengguk.wavespace.security;

import io.github.haengguk.wavespace.exceptions.RateLimitExceededException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Ticker;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.EnumMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

// 인스턴스 하나를 전제로 한 메모리 카운터. 인스턴스가 여러 대로 늘면 한도가 인스턴스 수만큼 늘어나므로
// Redis 같은 공유 저장소로 옮겨야 함. 재시작하면 카운터도 초기화됨.
@Component
public class RateLimiter {

    static final long MAX_KEYS_PER_RULE = 50_000;

    private final Ticker ticker;
    private final Map<RateLimitRule, Cache<String, Window>> caches = new EnumMap<>(RateLimitRule.class);

    @Autowired
    public RateLimiter() {
        this(Ticker.systemTicker());
    }

    RateLimiter(Ticker ticker) {
        this.ticker = ticker;
        for (RateLimitRule rule : RateLimitRule.values()) {
            // 카운터를 다시 쓰지 않고 안에서만 증가시켜 expireAfterWrite가 창 시작 시점 기준으로 고정됨
            caches.put(rule, Caffeine.newBuilder()
                    .ticker(ticker)
                    .expireAfterWrite(rule.window())
                    .maximumSize(MAX_KEYS_PER_RULE)
                    .build());
        }
    }

    // 시도 1회를 세고 한도를 넘으면 429
    public void consume(RateLimitRule rule, String key) {
        Window window = window(rule, key);
        if (window.count.incrementAndGet() > rule.limit()) {
            throw exceeded(rule, window);
        }
    }

    // 세지 않고 이미 한도에 도달했는지만 확인. 실패 횟수 제한처럼 성공한 요청은 세지 않는 규칙에 사용
    public void assertNotExceeded(RateLimitRule rule, String key) {
        Window window = caches.get(rule).getIfPresent(key);
        if (window != null && window.count.get() >= rule.limit()) {
            throw exceeded(rule, window);
        }
    }

    public void record(RateLimitRule rule, String key) {
        window(rule, key).count.incrementAndGet();
    }

    public void reset(RateLimitRule rule, String key) {
        caches.get(rule).invalidate(key);
    }

    private Window window(RateLimitRule rule, String key) {
        return caches.get(rule).get(key, k -> new Window(ticker.read()));
    }

    private RateLimitExceededException exceeded(RateLimitRule rule, Window window) {
        long elapsedNanos = ticker.read() - window.startedAtNanos;
        long remainingSeconds = TimeUnit.NANOSECONDS.toSeconds(rule.window().toNanos() - elapsedNanos) + 1;
        return new RateLimitExceededException(Math.max(1, remainingSeconds));
    }

    private static final class Window {
        private final long startedAtNanos;
        private final AtomicInteger count = new AtomicInteger();

        private Window(long startedAtNanos) {
            this.startedAtNanos = startedAtNanos;
        }
    }
}
