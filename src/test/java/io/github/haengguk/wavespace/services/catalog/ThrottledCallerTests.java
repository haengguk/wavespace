package io.github.haengguk.wavespace.services.catalog;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;

import java.time.Duration;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ThrottledCallerTests {

    private final List<Duration> sleeps = new ArrayList<>();
    private long nowNanos = 1_000_000_000_000L;

    private ThrottledCaller caller(Duration minInterval, int maxRetries) {
        return new ThrottledCaller("테스트", minInterval, Duration.ofSeconds(5), maxRetries, Duration.ofSeconds(60),
                duration -> {
                    sleeps.add(duration);
                    nowNanos += duration.toNanos();
                }, () -> nowNanos);
    }

    private Duration slept() {
        return sleeps.stream().reduce(Duration.ZERO, Duration::plus);
    }

    private HttpClientErrorException tooManyRequests(String retryAfter) {
        HttpHeaders headers = new HttpHeaders();
        if (retryAfter != null) {
            headers.set("Retry-After", retryAfter);
        }
        return HttpClientErrorException.create(HttpStatus.TOO_MANY_REQUESTS, "Too Many Requests", headers,
                new byte[0], null);
    }

    @Test
    void 첫_호출은_기다리지_않고_다음_호출은_최소_간격을_채운다() {
        ThrottledCaller caller = caller(Duration.ofSeconds(3), 3);

        caller.call(() -> "first");
        nowNanos += Duration.ofSeconds(1).toNanos();
        caller.call(() -> "second");

        assertThat(sleeps).containsExactly(Duration.ofSeconds(2));
    }

    @Test
    void 간격이_이미_지났으면_기다리지_않는다() {
        ThrottledCaller caller = caller(Duration.ofSeconds(3), 3);

        caller.call(() -> "first");
        nowNanos += Duration.ofSeconds(10).toNanos();
        caller.call(() -> "second");

        assertThat(sleeps).isEmpty();
    }

    @Test
    void 더_넓은_간격으로_부르면_직전_호출이_끝난_뒤_그만큼_기다리고_다음_기본_호출은_기본_간격이다() {
        ThrottledCaller caller = caller(Duration.ofSeconds(3), 3);

        caller.call(() -> "batch");
        caller.call(() -> "background", () -> Duration.ofSeconds(6));
        assertThat(slept()).isEqualTo(Duration.ofSeconds(6));

        sleeps.clear();
        caller.call(() -> "batch");
        assertThat(sleeps).containsExactly(Duration.ofSeconds(3));
    }

    @Test
    void 기본보다_짧은_간격으로_불러도_기본_간격을_지킨다() {
        ThrottledCaller caller = caller(Duration.ofSeconds(3), 3);

        caller.call(() -> "first");
        caller.call(() -> "second", () -> Duration.ZERO);

        assertThat(sleeps).containsExactly(Duration.ofSeconds(3));
    }

    @Test
    void 더_넓은_간격은_재시도에도_적용된다() {
        ThrottledCaller caller = caller(Duration.ofSeconds(3), 3);
        AtomicInteger calls = new AtomicInteger();

        caller.call(() -> {
            if (calls.incrementAndGet() == 1) {
                throw tooManyRequests("1");
            }
            return "ok";
        }, () -> Duration.ofSeconds(6));

        // 재시도 대기 1초도 6초 안에 포함
        assertThat(sleeps).startsWith(Duration.ofSeconds(1));
        assertThat(slept()).isEqualTo(Duration.ofSeconds(6));
    }

    @Test
    void 기다리는_도중에_급해지면_남은_대기를_기본_간격까지_줄인다() {
        ThrottledCaller caller = caller(Duration.ofSeconds(3), 3);
        caller.call(() -> "batch");
        long startedAt = nowNanos;

        caller.call(() -> "background", () -> nowNanos - startedAt < Duration.ofSeconds(1).toNanos()
                ? Duration.ofSeconds(6) : Duration.ZERO);

        assertThat(slept()).isEqualTo(Duration.ofSeconds(3));
    }

    @Test
    void 넓힌_간격을_기다리는_동안_기본_간격_호출은_막히지_않고_먼저_지나간다() throws Exception {
        CountDownLatch waiting = new CountDownLatch(1);
        AtomicReference<Duration> interval = new AtomicReference<>(Duration.ofMinutes(1));
        ThrottledCaller caller = new ThrottledCaller("테스트", Duration.ZERO, Duration.ofSeconds(5), 0,
                Duration.ofSeconds(60), duration -> {
                    waiting.countDown();
                    Thread.sleep(5);
                }, System::nanoTime);
        caller.call(() -> "first");
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<String> background = pool.submit(() -> caller.call(() -> "background", interval::get));
            assertThat(waiting.await(2, TimeUnit.SECONDS)).isTrue();

            assertThat(pool.submit(() -> caller.call(() -> "batch")).get(2, TimeUnit.SECONDS)).isEqualTo("batch");
            assertThat(background).isNotDone();

            interval.set(Duration.ZERO);
            assertThat(background.get(2, TimeUnit.SECONDS)).isEqualTo("background");
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void 호출_제한_응답은_Retry_After초만큼_기다린_뒤_다시_시도한다() {
        ThrottledCaller caller = caller(Duration.ZERO, 3);
        AtomicInteger calls = new AtomicInteger();

        String result = caller.call(() -> {
            if (calls.incrementAndGet() == 1) {
                throw tooManyRequests("12");
            }
            return "ok";
        });

        assertThat(result).isEqualTo("ok");
        assertThat(sleeps).containsExactly(Duration.ofSeconds(12));
    }

    @Test
    void Retry_After가_HTTP_날짜여도_따른다() {
        ThrottledCaller caller = caller(Duration.ZERO, 3);
        String date = DateTimeFormatter.RFC_1123_DATE_TIME.format(ZonedDateTime.now(ZoneOffset.UTC).plusSeconds(30));
        AtomicInteger calls = new AtomicInteger();

        caller.call(() -> {
            if (calls.incrementAndGet() == 1) {
                throw tooManyRequests(date);
            }
            return "ok";
        });

        assertThat(sleeps).hasSize(1);
        assertThat(sleeps.get(0)).isBetween(Duration.ofSeconds(25), Duration.ofSeconds(31));
    }

    @Test
    void Retry_After가_없으면_5초부터_두_배씩_늘려_기다린다() {
        ThrottledCaller caller = caller(Duration.ZERO, 3);
        AtomicInteger calls = new AtomicInteger();

        caller.call(() -> {
            if (calls.incrementAndGet() <= 3) {
                throw tooManyRequests(null);
            }
            return "ok";
        });

        assertThat(sleeps).containsExactly(Duration.ofSeconds(5), Duration.ofSeconds(10), Duration.ofSeconds(20));
    }

    @Test
    void 기준_대기가_5초보다_짧게_설정되어도_5초부터_시작한다() {
        ThrottledCaller caller = new ThrottledCaller("테스트", Duration.ZERO, Duration.ofSeconds(1), 1,
                Duration.ofSeconds(60), duration -> sleeps.add(duration), () -> nowNanos);
        AtomicInteger calls = new AtomicInteger();

        caller.call(() -> {
            if (calls.incrementAndGet() == 1) {
                throw tooManyRequests(null);
            }
            return "ok";
        });

        assertThat(sleeps).containsExactly(Duration.ofSeconds(5));
    }

    @Test
    void 재시도_횟수를_넘기면_마지막_예외를_그대로_던진다() {
        ThrottledCaller caller = caller(Duration.ZERO, 2);
        AtomicInteger calls = new AtomicInteger();

        assertThatThrownBy(() -> caller.call(() -> {
            calls.incrementAndGet();
            throw tooManyRequests("1");
        })).isInstanceOf(HttpClientErrorException.TooManyRequests.class);

        assertThat(calls).hasValue(3);
        assertThat(sleeps).hasSize(2);
    }

    @Test
    void 상한보다_긴_Retry_After는_기다리지_않고_중단한다() {
        ThrottledCaller caller = caller(Duration.ZERO, 3);
        AtomicInteger calls = new AtomicInteger();

        assertThatThrownBy(() -> caller.call(() -> {
            calls.incrementAndGet();
            throw tooManyRequests("3600");
        })).isInstanceOf(HttpClientErrorException.class);

        assertThat(calls).hasValue(1);
        assertThat(sleeps).isEmpty();
    }

    @Test
    void 지정한_상태_코드는_기본_목록에_없어도_재시도한다() {
        ThrottledCaller caller = new ThrottledCaller("테스트", Duration.ZERO, Duration.ofSeconds(5), 1,
                Duration.ofSeconds(60), duration -> {
                    sleeps.add(duration);
                    nowNanos += duration.toNanos();
                }, () -> nowNanos, Set.of(400));
        AtomicInteger calls = new AtomicInteger();

        String result = caller.call(() -> {
            if (calls.incrementAndGet() == 1) {
                throw HttpClientErrorException.create(HttpStatus.BAD_REQUEST, "Request Blocked", new HttpHeaders(),
                        new byte[0], null);
            }
            return "ok";
        });

        assertThat(result).isEqualTo("ok");
        assertThat(sleeps).containsExactly(Duration.ofSeconds(5));
    }

    @Test
    void 일시_장애가_아닌_HTTP_오류는_재시도하지_않는다() {
        ThrottledCaller caller = caller(Duration.ZERO, 3);
        AtomicInteger calls = new AtomicInteger();

        assertThatThrownBy(() -> caller.call(() -> {
            calls.incrementAndGet();
            throw HttpServerErrorException.create(HttpStatus.INTERNAL_SERVER_ERROR, "error", new HttpHeaders(),
                    new byte[0], null);
        })).isInstanceOf(HttpServerErrorException.class);

        assertThat(calls).hasValue(1);
        assertThat(sleeps).isEmpty();
    }

    @Test
    void 연결_실패는_백오프_후_다시_시도한다() {
        ThrottledCaller caller = caller(Duration.ZERO, 3);
        AtomicInteger calls = new AtomicInteger();

        String result = caller.call(() -> {
            if (calls.incrementAndGet() == 1) {
                throw new ResourceAccessException("timeout");
            }
            return "ok";
        });

        assertThat(result).isEqualTo("ok");
        assertThat(sleeps).containsExactly(Duration.ofSeconds(5));
    }

    @Test
    void 재시도_대기는_호출_간격_안에_포함된다() {
        ThrottledCaller caller = caller(Duration.ofSeconds(3), 3);
        AtomicInteger calls = new AtomicInteger();

        caller.call(() -> {
            if (calls.incrementAndGet() == 1) {
                throw tooManyRequests("1");
            }
            return "ok";
        });
        caller.call(() -> "next");

        // 재시도 대기 1초와 남은 간격 2초를 합쳐 마지막 요청에서 3초가 지난 뒤 다시 보내고, 다음 호출도 3초 간격을 지킨다.
        assertThat(sleeps).containsExactly(Duration.ofSeconds(1), Duration.ofSeconds(2), Duration.ofSeconds(3));
    }
}
