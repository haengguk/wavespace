package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

// KOPIS Open API 호출 설정. 서비스 키는 1인 1개·공유 금지라 환경 변수로만 주입
@ConfigurationProperties("app.kopis")
public record KopisProperties(
        @DefaultValue("") String serviceKey,
        // 초당 10회면 IP 차단. 1.1초 간격에서도 방화벽 차단(400)이 간혹 나와 여유를 둠
        @DefaultValue("1500ms") Duration minInterval,
        @DefaultValue("10s") Duration baseBackoff,
        @DefaultValue("3") int maxRetries,
        @DefaultValue("120s") Duration maxWait) {

    public boolean configured() {
        return serviceKey != null && !serviceKey.isBlank();
    }
}
