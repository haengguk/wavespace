package io.github.haengguk.wavespace.mail;

import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.web.client.RestClientAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.task.SyncTaskExecutor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.util.concurrent.Executor;

import static org.assertj.core.api.Assertions.assertThat;

class MailConfigTests {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(RestClientAutoConfiguration.class))
            .withUserConfiguration(MailConfig.class);

    @Test
    void resend는_API_키가_없으면_시작_단계에서_실패한다() {
        runner.withPropertyValues("app.mail.provider=resend", "app.mail.from=noreply@mail.test")
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(rootMessage(context.getStartupFailure())).contains("RESEND_API_KEY");
                });
    }

    @Test
    void resend는_보내는_주소가_없으면_시작_단계에서_실패한다() {
        runner.withPropertyValues("app.mail.provider=resend", "app.mail.resend-api-key=re_test_key")
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(rootMessage(context.getStartupFailure())).contains("APP_MAIL_FROM");
                });
    }

    @Test
    void resend는_키와_보내는_주소가_있으면_시작된다() {
        runner.withPropertyValues("app.mail.provider=resend", "app.mail.resend-api-key=re_test_key",
                        "app.mail.from=noreply@mail.test")
                .run(context -> assertThat(context.getBean(MailSender.class)).isInstanceOf(ResendMailSender.class));
    }

    @Test
    void log는_키_없이도_시작되고_기본값도_log다() {
        runner.withPropertyValues("app.mail.provider=log")
                .run(context -> assertThat(context.getBean(MailSender.class)).isInstanceOf(LoggingMailSender.class));
        runner.run(context -> assertThat(context.getBean(MailSender.class)).isInstanceOf(LoggingMailSender.class));
    }

    @Test
    void 알_수_없는_제공자는_시작_단계에서_실패한다() {
        runner.withPropertyValues("app.mail.provider=smtp").run(context -> {
            assertThat(context).hasFailed();
            assertThat(rootMessage(context.getStartupFailure())).contains("resend 또는 log").contains("smtp");
        });
    }

    @Test
    void 발송_실행기는_기본이_비동기이고_async_false면_요청_스레드에서_실행한다() {
        runner.run(context -> {
            Executor executor = context.getBean(MailConfig.MAIL_EXECUTOR, Executor.class);
            assertThat(executor).isInstanceOf(ThreadPoolTaskExecutor.class);
            ThreadPoolTaskExecutor pool = (ThreadPoolTaskExecutor) executor;
            assertThat(pool.getMaxPoolSize()).isEqualTo(2);
            assertThat(pool.getQueueCapacity()).isEqualTo(100);
        });
        runner.withPropertyValues("app.mail.async=false").run(context ->
                assertThat(context.getBean(MailConfig.MAIL_EXECUTOR, Executor.class)).isInstanceOf(SyncTaskExecutor.class));
    }

    private static String rootMessage(Throwable failure) {
        Throwable current = failure;
        while (current.getCause() != null) {
            current = current.getCause();
        }
        return current.getMessage();
    }
}
