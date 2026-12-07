package io.github.haengguk.wavespace.mail;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.core.task.SyncTaskExecutor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.web.client.RestClient;

import java.util.concurrent.Executor;
import java.util.concurrent.ThreadPoolExecutor;

@Configuration
@EnableConfigurationProperties(MailProperties.class)
public class MailConfig {

    public static final String MAIL_EXECUTOR = "mailExecutor";
    private static final String LOCAL_PROFILE = "local";

    // 알 수 없는 제공자나 키 누락은 첫 메일을 보낼 때가 아니라 시작 단계에서 실패
    @Bean
    public MailSender mailSender(MailProperties properties, RestClient.Builder restClientBuilder,
            Environment environment) {
        return switch (properties.provider()) {
            case "resend" -> new ResendMailSender(restClientBuilder, properties);
            case "log" -> new LoggingMailSender(environment.acceptsProfiles(Profiles.of(LOCAL_PROFILE)));
            default -> throw new IllegalStateException(
                    "app.mail.provider는 resend 또는 log여야 합니다: " + properties.provider());
        };
    }

    // 발송 지연이 응답 시간에 드러나 계정 존재 여부를 알려 주지 않도록 요청 스레드와 분리. 대기열이 차면 버림
    @Bean(MAIL_EXECUTOR)
    public Executor mailExecutor(MailProperties properties) {
        if (!properties.async()) {
            return new SyncTaskExecutor();
        }
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setThreadNamePrefix("mail-sender-");
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(2);
        executor.setQueueCapacity(100);
        executor.setRejectedExecutionHandler(new ThreadPoolExecutor.AbortPolicy());
        executor.setWaitForTasksToCompleteOnShutdown(true);
        executor.setAwaitTerminationSeconds(5);
        return executor;
    }
}
