package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

// ListenBrainz 비슷한 아티스트 수집. 연락처가 든 User-Agent는 환경 변수로만 받고, 비어 있으면 기능을 끔.
// labs API라 알고리즘 이름이 바뀌면 similar-algorithm만 바꿔 대응
@ConfigurationProperties("app.listenbrainz")
public record ListenBrainzProperties(
        @DefaultValue("") String userAgent,
        @DefaultValue("session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30")
        String similarAlgorithm,
        // 공식 한도가 초당 1회라 여유를 둔 간격
        @DefaultValue("1100ms") Duration minInterval,
        @DefaultValue("5s") Duration baseBackoff,
        @DefaultValue("2") int maxRetries,
        @DefaultValue("60s") Duration maxWait,
        @DefaultValue("30d") Duration foundRecheck,
        @DefaultValue("14d") Duration noneRecheck,
        @DefaultValue("10m") Duration onDemandCooldown,
        @DefaultValue("100") int onDemandQueueCapacity) {

    public boolean configured() {
        return userAgent != null && !userAgent.isBlank();
    }
}
