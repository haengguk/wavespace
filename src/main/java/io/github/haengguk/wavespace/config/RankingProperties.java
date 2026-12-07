package io.github.haengguk.wavespace.config;

import jakarta.validation.constraints.Min;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

// 커뮤니티 순위 점수 설정. 사전 가중치는 0이면 보정 없는 순수 평균이 됨.
@Validated
@ConfigurationProperties("wavespace.ranking")
public record RankingProperties(
        @DefaultValue("3") @Min(0) int priorWeight,
        @DefaultValue("2") @Min(1) int minRatings) {
}
