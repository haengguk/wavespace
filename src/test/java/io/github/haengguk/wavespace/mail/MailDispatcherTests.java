package io.github.haengguk.wavespace.mail;

import org.junit.jupiter.api.Test;

import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThat;

class MailDispatcherTests {

    private static final MailMessage MESSAGE = new MailMessage("to@mail.test", "제목", "본문", "<p>본문</p>");

    @Test
    void 발송_실패는_삼키고_요청을_실패시키지_않는다() {
        AtomicInteger calls = new AtomicInteger();
        MailSender failing = message -> {
            calls.incrementAndGet();
            throw new MailDeliveryException("Resend 응답 오류", 500);
        };
        MailSender broken = message -> {
            throw new IllegalStateException("to@mail.test");
        };

        assertThatCode(() -> new MailDispatcher(failing, Runnable::run).onMailRequested(new MailRequestedEvent(MESSAGE)))
                .doesNotThrowAnyException();
        assertThatCode(() -> new MailDispatcher(broken, Runnable::run).onMailRequested(new MailRequestedEvent(MESSAGE)))
                .doesNotThrowAnyException();
        assertThat(calls).hasValue(1);
    }

    @Test
    void 대기열이_가득_차_거절되어도_예외를_밖으로_내지_않는다() {
        Executor rejecting = command -> {
            throw new RejectedExecutionException("full");
        };
        AtomicInteger calls = new AtomicInteger();

        assertThatCode(() -> new MailDispatcher(message -> calls.incrementAndGet(), rejecting)
                .onMailRequested(new MailRequestedEvent(MESSAGE))).doesNotThrowAnyException();
        assertThat(calls).hasValue(0);
    }

    @Test
    void 정상이면_실행기에서_보낸다() {
        AtomicInteger calls = new AtomicInteger();

        new MailDispatcher(message -> calls.incrementAndGet(), Runnable::run)
                .onMailRequested(new MailRequestedEvent(MESSAGE));

        assertThat(calls).hasValue(1);
    }
}
