package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.models.RatingScale;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.math.BigDecimal;

// 취향 일치 계산 설정. 별점 값은 모두 5점 척도
@ConfigurationProperties("app.taste")
public record TasteProperties(
        // 같이 평가한 아티스트가 이보다 적으면 퍼센트를 내지 않음
        @DefaultValue("5") int minOverlap,
        // 별점 차 평균이 이 값 이상이면 0%. 평가가 높은 쪽에 몰려 별점 범위 전체(4.5)로 나누면 누구와도 비슷하게 나옴
        @DefaultValue("2.5") BigDecimal zeroMatchGap,
        // 두 사람 모두 이 점수 이상 준 아티스트가 '둘 다 높게 평가한 아티스트'
        @DefaultValue("4.0") BigDecimal favoriteMinRating) {

    // 별점 차가 날 수 있는 최대값(5.0 - 0.5)
    private static final BigDecimal MAX_GAP = RatingScale.MAX.subtract(RatingScale.MIN);

    public TasteProperties {
        if (minOverlap < 1 || zeroMatchGap.signum() <= 0 || zeroMatchGap.compareTo(MAX_GAP) > 0
                || !RatingScale.isValid(favoriteMinRating)) {
            throw new IllegalArgumentException("app.taste: min-overlap은 1 이상, zero-match-gap은 0 초과 "
                    + MAX_GAP + " 이하, favorite-min-rating은 0.5~5.0의 0.5 단위여야 합니다.");
        }
    }
}
