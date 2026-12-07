package io.github.haengguk.wavespace.models;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class RatingScaleTests {

    @Test
    void 반_단위_정수와_5점_척도를_오간다() {
        assertThat(RatingScale.toHalf(new BigDecimal("3.5"))).isEqualTo((byte) 7);
        assertThat(RatingScale.toHalf(new BigDecimal("5"))).isEqualTo((byte) 10);
        assertThat(RatingScale.fromHalf(7)).isEqualByComparingTo("3.5");
        assertThat(RatingScale.fromHalf(10).toPlainString()).isEqualTo("5.0");
    }

    @Test
    void 범위와_0_5_단위를_검사한다() {
        assertThat(RatingScale.isValid(new BigDecimal("0.5"))).isTrue();
        assertThat(RatingScale.isValid(new BigDecimal("5.00"))).isTrue();
        assertThat(RatingScale.isValid(new BigDecimal("0.4"))).isFalse();
        assertThat(RatingScale.isValid(new BigDecimal("5.5"))).isFalse();
        assertThat(RatingScale.isValid(new BigDecimal("3.3"))).isFalse();
        assertThat(RatingScale.isValid(null)).isFalse();
    }
}
