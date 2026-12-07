package io.github.haengguk.wavespace.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

import java.util.concurrent.ThreadPoolExecutor;

@Configuration
public class AdminJobConfig {

    public static final String ADMIN_JOB_EXECUTOR = "adminJobExecutor";

    // 스프링 기본 스케줄러는 스레드가 하나라 거기서 돌리면 예약 작업이 밀림. 수동 실행은 한 번에 하나.
    // 대기열 한 칸은 앞선 실행이 막 끝나 스레드가 반납되기 직전의 틈을 받는 자리
    @Bean(ADMIN_JOB_EXECUTOR)
    public ThreadPoolTaskExecutor adminJobExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setThreadNamePrefix("admin-job-");
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(1);
        executor.setQueueCapacity(1);
        executor.setRejectedExecutionHandler(new ThreadPoolExecutor.AbortPolicy());
        return executor;
    }
}
