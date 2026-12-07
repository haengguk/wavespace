package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

// 위키미디어 호출 설정. User-Agent는 연락처가 들어가므로 코드에 두지 않고 환경 변수로만 받는다.
@ConfigurationProperties("app.wikimedia")
public record WikimediaProperties(
        @DefaultValue("") String userAgent,
        // 동시 요청 1개, 요청 사이 1초 이상
        @DefaultValue("1s") Duration minInterval,
        @DefaultValue("5s") Duration baseBackoff,
        @DefaultValue("3") int maxRetries,
        @DefaultValue("60s") Duration maxWait,
        @DefaultValue("200") int maxArtistsPerRun,
        @DefaultValue("30d") Duration foundRecheck,
        @DefaultValue("14d") Duration noneRecheck) {

    // User-Agent가 없으면 위키미디어 정책에 맞지 않으므로 호출하지 않는다.
    public boolean configured() {
        return userAgent != null && !userAgent.isBlank();
    }
}
