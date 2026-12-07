package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

// MusicBrainz 호출 설정. 연락처가 든 User-Agent는 코드에 두지 않고 환경 변수로만 주입
@ConfigurationProperties("app.musicbrainz")
public record MusicBrainzProperties(
        @DefaultValue("") String userAgent,
        // 공식 한도가 초당 1회라 여유를 둔 간격
        @DefaultValue("1100ms") Duration minInterval,
        @DefaultValue("5s") Duration baseBackoff,
        @DefaultValue("2") int maxRetries,
        @DefaultValue("60s") Duration maxWait) {

    // User-Agent 없는 요청은 정책상 차단 대상이라 호출 생략
    public boolean configured() {
        return userAgent != null && !userAgent.isBlank();
    }
}
