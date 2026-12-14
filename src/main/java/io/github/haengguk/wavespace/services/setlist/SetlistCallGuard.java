package io.github.haengguk.wavespace.services.setlist;

import io.github.haengguk.wavespace.config.SetlistFmProperties;
import io.github.haengguk.wavespace.models.ExternalApi;
import io.github.haengguk.wavespace.services.ExternalApiUsageRecorder;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;

// 사용자 요청 경로라 오래 기다리지 않음. 일일 예산·정지 구간에 걸리면 바로 거절하고 캐시에 없는 요청만 실패.
// 최소 간격(기본 0.5초)만은 남은 시간만큼 기다림. 공연 세트리스트는 한 요청에서 여러 번 호출.
// 호출·거절 수는 날마다 DB에 더해 두고, 날이 바뀐 첫 호출(서버를 다시 띄운 뒤 포함)에 그날 쓴 양을 읽어 이어 셈
@Slf4j
@Component
public class SetlistCallGuard {

    // 관리 화면의 외부 API 사용량. pausedUntil은 정지 중일 때만
    public record Usage(boolean configured, int usedToday, int dailyBudget, LocalDateTime pausedUntil) {
    }

    private record Attempt(LocalDate day, boolean sent) {
    }

    private final SetlistFmProperties properties;
    private final ExternalApiUsageRecorder usage;
    private final Clock clock;
    private LocalDate budgetDate;
    private int usedToday;
    private Instant lastCallAt;
    private Instant pausedUntil;

    public SetlistCallGuard(SetlistFmProperties properties, ExternalApiUsageRecorder usage, Clock clock) {
        this.properties = properties;
        this.usage = usage;
        this.clock = clock;
    }

    // 기록은 잠금 밖에서. 기다리는 다른 호출이 DB 쓰기까지 기다리지 않게 함
    public boolean tryAcquire() {
        Attempt attempt = acquire();
        try {
            usage.record(ExternalApi.SETLIST_FM, attempt.day(), attempt.sent());
        } catch (RuntimeException e) {
            log.warn("setlist.fm 호출 수 기록 실패: {}", e.getClass().getSimpleName());
        }
        return attempt.sent();
    }

    private synchronized Attempt acquire() {
        Instant now = clock.instant();
        // 일일 예산은 서비스 시간대(한국)의 날짜 기준
        LocalDate today = LocalDate.ofInstant(now, clock.getZone());
        startDay(today);
        if (pausedUntil != null && now.isBefore(pausedUntil)) {
            return new Attempt(today, false);
        }
        if (usedToday >= properties.dailyBudget()) {
            return new Attempt(today, false);
        }
        if (lastCallAt != null) {
            Duration remaining = properties.minInterval().minus(Duration.between(lastCallAt, now));
            if (!remaining.isNegative() && !remaining.isZero()) {
                sleep(remaining);
                now = clock.instant();
            }
        }
        usedToday++;
        lastCallAt = now;
        return new Attempt(today, true);
    }

    // 날이 바뀌면 그날 이미 쓴 양부터. 읽지 못하면 0부터 세고 다음 날 다시 읽음
    private void startDay(LocalDate today) {
        if (today.equals(budgetDate)) {
            return;
        }
        budgetDate = today;
        try {
            usedToday = usage.callsOn(ExternalApi.SETLIST_FM, today);
        } catch (RuntimeException e) {
            log.warn("setlist.fm 오늘 호출 수 읽기 실패: {}", e.getClass().getSimpleName());
            usedToday = 0;
        }
    }

    void sleep(Duration duration) {
        try {
            Thread.sleep(duration.toMillis());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("setlist.fm 호출 대기 중 중단", e);
        }
    }

    public synchronized Usage snapshot() {
        Instant now = clock.instant();
        startDay(LocalDate.ofInstant(now, clock.getZone()));
        int used = usedToday;
        LocalDateTime paused = pausedUntil != null && now.isBefore(pausedUntil)
                ? LocalDateTime.ofInstant(pausedUntil, clock.getZone()) : null;
        return new Usage(properties.configured(), used, properties.dailyBudget(), paused);
    }

    public synchronized void pause() {
        pausedUntil = clock.instant().plus(properties.pauseAfterThrottle());
    }
}
