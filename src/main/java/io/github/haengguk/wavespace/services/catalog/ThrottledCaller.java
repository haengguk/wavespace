package io.github.haengguk.wavespace.services.catalog;

import lombok.extern.slf4j.Slf4j;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Optional;
import java.util.Set;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

// 배치가 외부 API를 부를 때 호출 사이 간격을 지키고, 호출 제한 응답은 Retry-After를 따라 다시 시도한다.
// 사용자 요청 경로가 아닌 배치 전용이므로 대기 중에 스레드를 붙잡아도 된다.
@Slf4j
public class ThrottledCaller {

    private static final Duration MIN_BACKOFF = Duration.ofSeconds(5);
    // 넓힌 간격을 기다리는 동안 간격을 다시 묻는 주기
    private static final Duration INTERVAL_RECHECK = Duration.ofMillis(500);
    // 호출 제한과 일시 장애 응답
    public static final Set<Integer> DEFAULT_RETRYABLE_STATUSES = Set.of(403, 429, 503);

    @FunctionalInterface
    public interface Sleeper {
        void sleep(Duration duration) throws InterruptedException;
    }

    private final String name;
    private final Duration minInterval;
    private final Duration baseBackoff;
    private final int maxRetries;
    private final Duration maxWait;
    private final Sleeper sleeper;
    private final LongSupplier nanoClock;
    private final Set<Integer> retryableStatuses;
    private Long lastCallNanos;

    public ThrottledCaller(String name, Duration minInterval, Duration baseBackoff, int maxRetries,
            Duration maxWait) {
        this(name, minInterval, baseBackoff, maxRetries, maxWait, DEFAULT_RETRYABLE_STATUSES);
    }

    public ThrottledCaller(String name, Duration minInterval, Duration baseBackoff, int maxRetries,
            Duration maxWait, Set<Integer> retryableStatuses) {
        this(name, minInterval, baseBackoff, maxRetries, maxWait,
                duration -> Thread.sleep(duration.toMillis()), System::nanoTime, retryableStatuses);
    }

    ThrottledCaller(String name, Duration minInterval, Duration baseBackoff, int maxRetries, Duration maxWait,
            Sleeper sleeper, LongSupplier nanoClock) {
        this(name, minInterval, baseBackoff, maxRetries, maxWait, sleeper, nanoClock, DEFAULT_RETRYABLE_STATUSES);
    }

    ThrottledCaller(String name, Duration minInterval, Duration baseBackoff, int maxRetries, Duration maxWait,
            Sleeper sleeper, LongSupplier nanoClock, Set<Integer> retryableStatuses) {
        this.name = name;
        this.minInterval = minInterval;
        this.baseBackoff = baseBackoff;
        this.maxRetries = maxRetries;
        this.maxWait = maxWait;
        this.sleeper = sleeper;
        this.nanoClock = nanoClock;
        this.retryableStatuses = Set.copyOf(retryableStatuses);
    }

    public <T> T call(Supplier<T> request) {
        return call(request, () -> Duration.ZERO);
    }

    // 급하지 않은 호출이 같은 한도를 덜 쓰도록 이번 호출만 더 넓은 간격으로. 한도를 지키려고 기본 간격보다 짧게는 줄이지 않음.
    // 마지막 호출 시각을 함께 세야 해서 느린 호출기를 따로 만들지 않고 같은 호출기에 간격만 넘김.
    // 넓힌 만큼은 잠금 밖에서 기다려 그사이 기본 간격 호출이 먼저 지나가고, 급해지면 남은 대기를 줄이도록 간격을 다시 물음
    public <T> T call(Supplier<T> request, Supplier<Duration> interval) {
        int attempt = 0;
        while (true) {
            Duration wanted = interval.get();
            Duration early;
            synchronized (this) {
                early = wanted.compareTo(minInterval) > 0 ? remaining(wanted) : Duration.ZERO;
                if (early.isZero()) {
                    sleepUnlessZero(remaining(minInterval));
                    try {
                        return invoke(request);
                    } catch (RestClientResponseException e) {
                        if (!retryableStatuses.contains(e.getStatusCode().value())) {
                            throw e;
                        }
                        Optional<Duration> retryAfter = retryAfter(e);
                        Duration wait = retryAfter.isPresent() ? retryAfter.get() : backoff(attempt);
                        prepareRetry(e, attempt, wait, "HTTP " + e.getStatusCode().value());
                    } catch (ResourceAccessException e) {
                        prepareRetry(e, attempt, backoff(attempt), "연결 또는 응답 시간 초과");
                    }
                    attempt++;
                }
            }
            sleepUnlessZero(early.compareTo(INTERVAL_RECHECK) < 0 ? early : INTERVAL_RECHECK);
        }
    }

    // 호출 간격은 요청이 끝난 시각부터 센다. 재시도 대기 시간도 그 간격 안에 포함된다.
    private <T> T invoke(Supplier<T> request) {
        try {
            return request.get();
        } finally {
            lastCallNanos = nanoClock.getAsLong();
        }
    }

    // 다시 시도하지 않을 때는 원래 예외를 그대로 던지고, 시도할 때는 기다린 뒤 돌아간다.
    private void prepareRetry(RuntimeException cause, int attempt, Duration wait, String reason) {
        if (attempt >= maxRetries) {
            throw cause;
        }
        if (wait.compareTo(maxWait) > 0) {
            log.warn("{} 호출 제한: {} 대기 요구가 상한({})을 넘어 이번 실행을 중단합니다.", name, wait, maxWait);
            throw cause;
        }
        log.warn("{} 호출 실패({}): {}초 뒤 다시 시도합니다. ({}/{})", name, reason, wait.toSeconds(), attempt + 1,
                maxRetries);
        sleep(wait);
    }

    // 마지막 호출에서 간격이 찰 때까지 남은 시간. 이미 지났으면 0
    private Duration remaining(Duration interval) {
        if (lastCallNanos == null) {
            return Duration.ZERO;
        }
        Duration left = interval.minus(Duration.ofNanos(nanoClock.getAsLong() - lastCallNanos));
        return left.isNegative() ? Duration.ZERO : left;
    }

    private void sleepUnlessZero(Duration duration) {
        if (!duration.isZero()) {
            sleep(duration);
        }
    }

    // Retry-After가 없을 때는 5초 이상에서 시작해 두 배씩 늘린다.
    private Duration backoff(int attempt) {
        Duration base = baseBackoff.compareTo(MIN_BACKOFF) < 0 ? MIN_BACKOFF : baseBackoff;
        return base.multipliedBy(1L << Math.min(attempt, 10));
    }

    static Optional<Duration> retryAfter(RestClientResponseException exception) {
        if (exception.getResponseHeaders() == null) {
            return Optional.empty();
        }
        String value = exception.getResponseHeaders().getFirst("Retry-After");
        if (value == null || value.isBlank()) {
            return Optional.empty();
        }
        String trimmed = value.trim();
        try {
            return Optional.of(Duration.ofSeconds(Long.parseLong(trimmed)));
        } catch (NumberFormatException ignored) {
            // 초 단위가 아니면 HTTP 날짜 형식으로 해석한다.
        }
        try {
            Instant at = ZonedDateTime.parse(trimmed, DateTimeFormatter.RFC_1123_DATE_TIME).toInstant();
            Duration wait = Duration.between(Instant.now(), at);
            return Optional.of(wait.isNegative() ? Duration.ZERO : wait);
        } catch (DateTimeParseException e) {
            return Optional.empty();
        }
    }

    private void sleep(Duration duration) {
        try {
            sleeper.sleep(duration);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(name + " 호출 대기 중 중단되었습니다.", e);
        }
    }
}
