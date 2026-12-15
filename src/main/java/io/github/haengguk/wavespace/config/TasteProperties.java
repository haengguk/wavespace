package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.models.RatingScale;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.math.BigDecimal;

// 취향 일치 계산 설정. 별점 값은 모두 5점 척도
@ConfigurationProperties("app.taste")
public record TasteProperties(
        // 같이 평가한 아티스트가 이보다 적으면 퍼센트를 내지 않고 이웃 목록에도 넣지 않음
        @DefaultValue("5") int minOverlap,
        // 별점 차 평균이 이 값 이상이면 0%. 평가가 높은 쪽에 몰려 별점 범위 전체(4.5)로 나누면 누구와도 비슷하게 나옴
        @DefaultValue("2.5") BigDecimal zeroMatchGap,
        // 두 사람 모두 이 점수 이상 준 아티스트가 '둘 다 높게 평가한 아티스트'
        @DefaultValue("4.0") BigDecimal favoriteMinRating,
        // 순위 점수 = 퍼센트 × 겹침 / (겹침 + rank-prior). 겹침이 적은 우연한 100%가 겹침 많은 70%를 앞서지 않도록
        @DefaultValue("5") int rankPrior,
        // 추천 사용자 맨 앞에 둘 이웃의 하한. 취향이 먼 이웃이 '취향 일치 20%' 같은 사유로 추천되지 않도록
        @DefaultValue("50") int suggestionMinPercent,
        // 디깅 후보로 쓰는 이웃: 팔로우하지 않았고 일치가 dig-min-percent 이상인 사람을 순위 점수 순으로 dig-neighbors명,
        // 그들이 dig-min-rating 이상 준 곡
        @DefaultValue("70") int digMinPercent,
        @DefaultValue("10") int digNeighbors,
        @DefaultValue("4.5") BigDecimal digMinRating,
        // 이웃 전체 계산은 외부 호출 없이 DB만 써서 카탈로그 배치와 따로 켜고 끔
        @DefaultValue("true") boolean syncEnabled,
        // 정리 작업(03:20~03:50) 뒤, 외부 데이터 작업(04:00~) 앞. 시간대는 Asia/Seoul
        @DefaultValue("0 55 3 * * *") String syncCron) {

    // 별점 차가 날 수 있는 최대값(5.0 - 0.5)
    private static final BigDecimal MAX_GAP = RatingScale.MAX.subtract(RatingScale.MIN);

    public TasteProperties {
        if (minOverlap < 1 || zeroMatchGap.signum() <= 0 || zeroMatchGap.compareTo(MAX_GAP) > 0
                || !RatingScale.isValid(favoriteMinRating) || rankPrior < 0
                || suggestionMinPercent < 0 || suggestionMinPercent > 100
                || digMinPercent < 0 || digMinPercent > 100 || digNeighbors < 1 || !RatingScale.isValid(digMinRating)) {
            throw new IllegalArgumentException("app.taste: min-overlap은 1 이상, zero-match-gap은 0 초과 "
                    + MAX_GAP + " 이하, favorite-min-rating·dig-min-rating은 0.5~5.0의 0.5 단위, rank-prior는 0 이상, "
                    + "suggestion-min-percent·dig-min-percent는 0~100, dig-neighbors는 1 이상이어야 합니다.");
        }
    }
}
