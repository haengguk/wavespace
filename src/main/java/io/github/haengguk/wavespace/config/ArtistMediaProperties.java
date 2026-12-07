package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

// 아티스트 화면을 처음 연 순간의 사진 즉시 수집. 정기 배치 설정과 따로 켜고 끔
@ConfigurationProperties("app.artist-media")
public record ArtistMediaProperties(
        @DefaultValue("true") boolean onDemandEnabled,
        // 같은 아티스트를 다시 수집하기까지의 최소 간격
        @DefaultValue("10m") Duration onDemandCooldown,
        @DefaultValue("100") int onDemandQueueCapacity) {
}
