package io.github.haengguk.wavespace.services;

import com.github.benmanes.caffeine.cache.Ticker;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

class LinkTicketStoreTests {

    private final AtomicLong nanos = new AtomicLong();
    private LinkTicketStore store;

    @BeforeEach
    void setUp() {
        Ticker ticker = nanos::get;
        store = new LinkTicketStore(ticker);
    }

    @Test
    void 티켓은_한_번만_사용할_수_있다() {
        String ticket = store.issue(7L);

        assertThat(store.consume(ticket)).contains(7L);
        assertThat(store.consume(ticket)).isEmpty();
    }

    @Test
    void 티켓은_2분이_지나면_만료된다() {
        String ticket = store.issue(7L);

        nanos.addAndGet(Duration.ofMinutes(2).minusSeconds(1).toNanos());
        String stillValid = store.issue(8L);
        assertThat(store.consume(ticket)).contains(7L);

        String expired = store.issue(9L);
        nanos.addAndGet(Duration.ofMinutes(2).plusSeconds(1).toNanos());
        assertThat(store.consume(expired)).isEmpty();
        assertThat(store.consume(stillValid)).isEmpty();
    }

    @Test
    void 발급한_적_없거나_비어_있는_티켓은_거절한다() {
        store.issue(7L);

        assertThat(store.consume("never-issued")).isEmpty();
        assertThat(store.consume("")).isEmpty();
        assertThat(store.consume("   ")).isEmpty();
        assertThat(store.consume(null)).isEmpty();
    }

    @Test
    void 발급할_때마다_다른_티켓이_나온다() {
        assertThat(store.issue(7L)).isNotEqualTo(store.issue(7L));
    }
}
