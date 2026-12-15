package io.github.haengguk.wavespace.services;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Ticker;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Duration;

// 비밀번호 없는 계정이 연결된 소셜 계정으로 다시 로그인해 본인을 확인한 기록. 이 시간 안에 한 번의 민감 작업을 허용.
// 인스턴스가 하나라는 전제의 메모리 저장이라 재시작하면 다시 확인받아야 함
@Component
public class RecentAuthStore {

    public static final Duration TTL = Duration.ofMinutes(10);
    static final long MAX_ENTRIES = 10_000;

    private final Cache<Long, Boolean> confirmed;

    @Autowired
    public RecentAuthStore() {
        this(Ticker.systemTicker());
    }

    RecentAuthStore(Ticker ticker) {
        this.confirmed = Caffeine.newBuilder()
                .ticker(ticker)
                .expireAfterWrite(TTL)
                .maximumSize(MAX_ENTRIES)
                .build();
    }

    public void mark(Long userId) {
        confirmed.put(userId, Boolean.TRUE);
    }

    public boolean isRecent(Long userId) {
        return confirmed.getIfPresent(userId) != null;
    }

    public void consume(Long userId) {
        confirmed.invalidate(userId);
    }
}
