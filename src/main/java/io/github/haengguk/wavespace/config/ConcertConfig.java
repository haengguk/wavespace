package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.services.catalog.ThrottledCaller;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.HashSet;
import java.util.Set;

@Configuration
@EnableConfigurationProperties({KopisProperties.class, ConcertSyncProperties.class})
public class ConcertConfig {

    public static final String KOPIS_CALLER = "kopisCaller";

    // KOPIS 방화벽의 일시 차단은 400 "Request Blocked"로 와서 재시도 대상에 추가.
    // 변수 오류는 HTTP 200과 결과 코드로 오므로 400을 다시 보내도 잘못된 요청이 반복되지 않음
    @Bean(KOPIS_CALLER)
    public ThrottledCaller kopisCaller(KopisProperties properties) {
        Set<Integer> retryable = new HashSet<>(ThrottledCaller.DEFAULT_RETRYABLE_STATUSES);
        retryable.add(400);
        return new ThrottledCaller("KOPIS", properties.minInterval(), properties.baseBackoff(),
                properties.maxRetries(), properties.maxWait(), retryable);
    }
}
