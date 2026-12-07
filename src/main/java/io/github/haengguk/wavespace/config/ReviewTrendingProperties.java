package io.github.haengguk.wavespace.config;

import jakarta.validation.constraints.Min;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

// 요즘 뜨는 리뷰 설정. 반응을 모으는 기간(일)과 순위에 넣는 최소 반응 수
@Validated
@ConfigurationProperties("wavespace.reviews")
public record ReviewTrendingProperties(
        @DefaultValue("7") @Min(1) int trendingDays,
        @DefaultValue("2") @Min(1) int trendingMinReactions) {
}
