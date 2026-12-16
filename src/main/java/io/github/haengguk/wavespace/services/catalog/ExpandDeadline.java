package io.github.haengguk.wavespace.services.catalog;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.function.BooleanSupplier;

// 곡 풀 확장 실행 하나의 시간 상한. 멈추는 시각과 최대 시간 중 먼저 오는 쪽.
// 외부 호출마다 직전에 물어 거짓이면 그 호출부터 시작하지 않음
class ExpandDeadline implements BooleanSupplier {

    // 멈추는 시각 뒤 이만큼은 수동 실행도 시작하지 않음. 03:00 DB 백업과 겹침 방지
    static final Duration QUIET_PERIOD = Duration.ofMinutes(30);

    private final Clock clock;
    private final LocalDateTime endsAt;
    private boolean reached;

    ExpandDeadline(Clock clock, LocalTime stopAt, Duration maxDuration) {
        this.clock = clock;
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDateTime nextStop = lastStop(now, stopAt).plusDays(1);
        LocalDateTime longest = now.plus(maxDuration);
        this.endsAt = nextStop.isBefore(longest) ? nextStop : longest;
    }

    static boolean isQuiet(LocalDateTime now, LocalTime stopAt) {
        return now.isBefore(lastStop(now, stopAt).plus(QUIET_PERIOD));
    }

    private static LocalDateTime lastStop(LocalDateTime now, LocalTime stopAt) {
        LocalDateTime today = now.toLocalDate().atTime(stopAt);
        return today.isAfter(now) ? today.minusDays(1) : today;
    }

    // 아직 호출을 시작해도 되는지
    @Override
    public boolean getAsBoolean() {
        reached = reached || !LocalDateTime.now(clock).isBefore(endsAt);
        return !reached;
    }

    // 시간이 다 돼 시작하지 않은 호출이 있는지
    boolean reached() {
        return reached;
    }
}
