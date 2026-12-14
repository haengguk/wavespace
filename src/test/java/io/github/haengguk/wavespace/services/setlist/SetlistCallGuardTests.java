package io.github.haengguk.wavespace.services.setlist;

import io.github.haengguk.wavespace.config.SetlistFmProperties;
import io.github.haengguk.wavespace.models.ExternalApi;
import io.github.haengguk.wavespace.services.ExternalApiUsageRecorder;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class SetlistCallGuardTests {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    private static final class MutableClock extends Clock {

        private Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return SEOUL;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    // 한국 시간 2026-12-02 23:59:00
    private final MutableClock clock = new MutableClock(Instant.parse("2026-12-02T14:59:00Z"));

    private final List<Duration> sleeps = new ArrayList<>();

    // 날짜별 보낸 수·거절 수를 메모리에 쌓는 기록기. failing이면 읽기·쓰기 모두 실패
    private static final class FakeUsage extends ExternalApiUsageRecorder {

        private final Map<LocalDate, int[]> days = new HashMap<>();
        private boolean failing;

        FakeUsage() {
            super(null);
        }

        @Override
        public void record(ExternalApi api, LocalDate day, boolean sent) {
            if (failing) {
                throw new IllegalStateException("db down");
            }
            days.computeIfAbsent(day, key -> new int[2])[sent ? 0 : 1]++;
        }

        @Override
        public int callsOn(ExternalApi api, LocalDate day) {
            if (failing) {
                throw new IllegalStateException("db down");
            }
            return days.getOrDefault(day, new int[2])[0];
        }

        int[] on(LocalDate day) {
            return days.getOrDefault(day, new int[2]);
        }
    }

    private final FakeUsage usage = new FakeUsage();

    private SetlistCallGuard guard(int dailyBudget) {
        return new SetlistCallGuard(new SetlistFmProperties("key", Duration.ofMillis(500), dailyBudget,
                Duration.ofMinutes(10)), usage, clock) {
            @Override
            void sleep(Duration duration) {
                sleeps.add(duration);
                clock.advance(duration);
            }
        };
    }

    @Test
    void 최소_간격_안의_호출은_남은_시간만큼만_기다린다() {
        SetlistCallGuard guard = guard(100);

        assertThat(guard.tryAcquire()).isTrue();
        clock.advance(Duration.ofMillis(200));
        assertThat(guard.tryAcquire()).isTrue();
        clock.advance(Duration.ofSeconds(1));
        assertThat(guard.tryAcquire()).isTrue();

        assertThat(sleeps).containsExactly(Duration.ofMillis(300));
    }

    @Test
    void 일일_예산을_다_쓰면_한국_날짜가_바뀔_때까지_거절한다() {
        SetlistCallGuard guard = guard(2);

        assertThat(guard.tryAcquire()).isTrue();
        clock.advance(Duration.ofSeconds(1));
        assertThat(guard.tryAcquire()).isTrue();
        clock.advance(Duration.ofSeconds(1));
        assertThat(guard.tryAcquire()).isFalse();

        clock.advance(Duration.ofMinutes(1));
        assertThat(guard.tryAcquire()).isTrue();

        // 날마다 보낸 수와 거절 수를 따로 남김
        assertThat(usage.on(LocalDate.of(2026, 12, 2))).containsExactly(2, 1);
        assertThat(usage.on(LocalDate.of(2026, 12, 3))).containsExactly(1, 0);
    }

    @Test
    void 서버를_다시_띄워도_그날_쓴_양부터_이어_센다() {
        SetlistCallGuard before = guard(3);
        assertThat(before.tryAcquire()).isTrue();
        clock.advance(Duration.ofSeconds(1));
        assertThat(before.tryAcquire()).isTrue();

        SetlistCallGuard restarted = guard(3);
        assertThat(restarted.snapshot().usedToday()).isEqualTo(2);
        clock.advance(Duration.ofSeconds(1));
        assertThat(restarted.tryAcquire()).isTrue();
        clock.advance(Duration.ofSeconds(1));
        assertThat(restarted.tryAcquire()).isFalse();
    }

    @Test
    void 기록이_실패해도_호출은_막지_않는다() {
        usage.failing = true;
        SetlistCallGuard guard = guard(100);

        assertThat(guard.tryAcquire()).isTrue();
        assertThat(guard.snapshot().usedToday()).isEqualTo(1);
    }

    @Test
    void 호출_제한을_받은_뒤에는_정지_시간_동안_거절한다() {
        SetlistCallGuard guard = guard(100);
        guard.pause();

        clock.advance(Duration.ofMinutes(9));
        assertThat(guard.tryAcquire()).isFalse();
        clock.advance(Duration.ofMinutes(1));
        assertThat(guard.tryAcquire()).isTrue();
    }
}
