package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.TasteProperties;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// 취향 일치 % 환산의 경계값. 별점 차는 반 단위(1 = 0.5점)로 넣음
class TasteMatchServiceTests {

    private final TasteMatchService service = serviceWith(new BigDecimal("2.5"));

    @Test
    void 별점_차_0점은_100퍼센트_0_5점은_80퍼센트다() {
        assertThat(service.matchPercent(BigDecimal.ZERO)).isEqualTo(100);
        assertThat(service.matchPercent(BigDecimal.ONE)).isEqualTo(80);
        // 0.75점 = 70%, 1.5점 = 40%
        assertThat(service.matchPercent(new BigDecimal("1.5"))).isEqualTo(70);
        assertThat(service.matchPercent(BigDecimal.valueOf(3))).isEqualTo(40);
    }

    @Test
    void 별점_차_2_5점_이상은_0퍼센트이고_음수가_되지_않는다() {
        assertThat(service.matchPercent(BigDecimal.valueOf(5))).isZero();
        assertThat(service.matchPercent(new BigDecimal("4.98"))).isZero();
        assertThat(service.matchPercent(BigDecimal.valueOf(9))).isZero();
    }

    @Test
    void 퍼센트는_반올림하고_0_5는_올린다() {
        // 100 - 1.025 × 20 = 79.5
        assertThat(service.matchPercent(new BigDecimal("1.025"))).isEqualTo(80);
        // 100 - 1.03 × 20 = 79.4
        assertThat(service.matchPercent(new BigDecimal("1.03"))).isEqualTo(79);
        // 사용자 평균에서 나오는 순환소수. 100 - (4/3) × 20 = 73.33…
        assertThat(service.matchPercent(new BigDecimal("1.3333333333333333"))).isEqualTo(73);
    }

    @Test
    void 환산_기준을_바꾸면_같은_별점_차의_퍼센트도_바뀐다() {
        // 4.5점 기준: 100 - 0.5 / 4.5 × 100 = 88.88…
        assertThat(serviceWith(new BigDecimal("4.5")).matchPercent(BigDecimal.ONE)).isEqualTo(89);
    }

    @Test
    void 설정이_범위를_벗어나면_시작하지_않는다() {
        assertThatThrownBy(() -> properties(0, new BigDecimal("2.5"), new BigDecimal("4.0"), 5))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> properties(5, BigDecimal.ZERO, new BigDecimal("4.0"), 5))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> properties(5, new BigDecimal("4.6"), new BigDecimal("4.0"), 5))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> properties(5, new BigDecimal("2.5"), new BigDecimal("4.2"), 5))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> properties(5, new BigDecimal("2.5"), new BigDecimal("4.0"), -1))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void 순위_점수는_겹침이_적으면_퍼센트보다_크게_줄어든다() {
        // 4.2절 표. 5팀 100% = 50, 8팀 80% = 49.23, 30팀 70% = 60, 12팀 40% = 28.24
        assertThat(service.rankScore(100, 5)).isEqualByComparingTo("50.00");
        assertThat(service.rankScore(80, 8)).isEqualByComparingTo("49.23");
        assertThat(service.rankScore(70, 30)).isEqualByComparingTo("60.00");
        assertThat(service.rankScore(40, 12)).isEqualByComparingTo("28.24");
        assertThat(service.rankScore(0, 9)).isEqualByComparingTo("0");
    }

    private static TasteMatchService serviceWith(BigDecimal zeroMatchGap) {
        return new TasteMatchService(null, null, null, null, properties(5, zeroMatchGap, new BigDecimal("4.0"), 5));
    }

    private static TasteProperties properties(int minOverlap, BigDecimal zeroMatchGap, BigDecimal favoriteMinRating,
            int rankPrior) {
        return new TasteProperties(minOverlap, zeroMatchGap, favoriteMinRating, rankPrior, 50, 70, 10,
                new BigDecimal("4.5"), true, "0 55 3 * * *");
    }
}
