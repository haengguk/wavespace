package io.github.haengguk.wavespace.services.catalog;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ExpandDeadlineTests {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final LocalTime STOP_AT = LocalTime.of(2, 50);
    private static final Duration MAX = Duration.ofMinutes(50);

    private final Clock clock = mock(Clock.class);

    @Test
    void 멈추는_시각과_최대_시간_중_먼저_오는_쪽에서_멈춘다() {
        assertThat(endOf("2026-12-17T02:00", MAX)).isEqualTo("2026-12-17T02:50");
        assertThat(endOf("2026-12-17T02:30", MAX)).isEqualTo("2026-12-17T02:50");
        assertThat(endOf("2026-12-17T01:00", MAX)).isEqualTo("2026-12-17T01:50");
        assertThat(endOf("2026-12-17T14:00", MAX)).isEqualTo("2026-12-17T14:50");
        assertThat(endOf("2026-12-17T23:50", Duration.ofHours(5))).isEqualTo("2026-12-18T02:50");
    }

    @Test
    void 한_번_멈추면_시계가_되돌아가도_다시_시작하지_않는다() {
        at("2026-12-17T02:00");
        ExpandDeadline deadline = new ExpandDeadline(clock, STOP_AT, MAX);
        assertThat(deadline.getAsBoolean()).isTrue();
        assertThat(deadline.reached()).isFalse();

        at("2026-12-17T02:50");
        assertThat(deadline.getAsBoolean()).isFalse();
        at("2026-12-17T02:10");
        assertThat(deadline.getAsBoolean()).isFalse();
        assertThat(deadline.reached()).isTrue();
    }

    @Test
    void 멈추는_시각부터_30분은_시작하지_않는_시간이고_자정을_넘겨도_같다() {
        for (String quiet : List.of("2026-12-17T02:50", "2026-12-17T03:00", "2026-12-17T03:19:59")) {
            assertThat(ExpandDeadline.isQuiet(LocalDateTime.parse(quiet), STOP_AT)).as(quiet).isTrue();
        }
        for (String open : List.of("2026-12-17T02:49:59", "2026-12-17T03:20", "2026-12-17T14:00")) {
            assertThat(ExpandDeadline.isQuiet(LocalDateTime.parse(open), STOP_AT)).as(open).isFalse();
        }
        LocalTime nearMidnight = LocalTime.of(23, 45);
        assertThat(ExpandDeadline.isQuiet(LocalDateTime.parse("2026-12-18T00:10"), nearMidnight)).isTrue();
        assertThat(ExpandDeadline.isQuiet(LocalDateTime.parse("2026-12-18T00:15"), nearMidnight)).isFalse();
    }

    // 1분씩 움직여 처음 거짓이 되는 시각
    private String endOf(String start, Duration maxDuration) {
        at(start);
        ExpandDeadline deadline = new ExpandDeadline(clock, STOP_AT, maxDuration);
        LocalDateTime now = LocalDateTime.parse(start);
        while (deadline.getAsBoolean()) {
            now = now.plusMinutes(1);
            at(now.toString());
        }
        return now.toString();
    }

    private void at(String time) {
        Instant instant = LocalDateTime.parse(time).atZone(SEOUL).toInstant();
        when(clock.instant()).thenReturn(instant);
        when(clock.getZone()).thenReturn(SEOUL);
    }
}
