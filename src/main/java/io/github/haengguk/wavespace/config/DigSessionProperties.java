package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

// 디깅 세션 조립 설정. 대표곡 비율은 한 아티스트에서 고를 곡을 1~2위 대표곡에서 뽑을 확률
@ConfigurationProperties("app.dig.session")
public record DigSessionProperties(
        @DefaultValue("0.5") double featuredRatioUnknown,
        @DefaultValue("0.2") double featuredRatioKnown) {
}
