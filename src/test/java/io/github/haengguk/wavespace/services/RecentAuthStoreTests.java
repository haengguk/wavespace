package io.github.haengguk.wavespace.services;

import com.github.benmanes.caffeine.cache.Ticker;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

class RecentAuthStoreTests {

    private final AtomicLong nanos = new AtomicLong();
    private RecentAuthStore store;

    @BeforeEach
    void setUp() {
        Ticker ticker = nanos::get;
        store = new RecentAuthStore(ticker);
    }

    @Test
    void 재인증_기록은_10분_동안만_유효하다() {
        store.mark(7L);

        nanos.addAndGet(RecentAuthStore.TTL.minusSeconds(1).toNanos());
        assertThat(store.isRecent(7L)).isTrue();

        nanos.addAndGet(Duration.ofSeconds(1).toNanos());
        assertThat(store.isRecent(7L)).isFalse();
    }

    @Test
    void 소진하면_바로_사라지고_회원마다_따로_둔다() {
        store.mark(7L);
        store.mark(8L);

        store.consume(7L);

        assertThat(store.isRecent(7L)).isFalse();
        assertThat(store.isRecent(8L)).isTrue();
    }
}
