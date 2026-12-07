package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

// Fanart.tv 음악 이미지 설정. 키가 비어 있으면 수집과 응답 모두 위키미디어만 사용
// 비상업 무료 키 전제라 수익화하면 키를 비우는 것만으로 끔
@ConfigurationProperties("app.fanart")
public record FanartProperties(
        @DefaultValue("") String apiKey,
        // 개인 키. 있으면 새로 올라온 이미지를 더 빨리 받음
        @DefaultValue("") String clientKey,
        @DefaultValue("500ms") Duration minInterval,
        @DefaultValue("5s") Duration baseBackoff,
        @DefaultValue("2") int maxRetries,
        @DefaultValue("30s") Duration maxWait,
        @DefaultValue("30d") Duration foundRecheck,
        @DefaultValue("14d") Duration noneRecheck) {

    public boolean configured() {
        return apiKey != null && !apiKey.isBlank();
    }

    public boolean hasClientKey() {
        return clientKey != null && !clientKey.isBlank();
    }
}
