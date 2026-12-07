package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.RatingBucketDto;
import io.github.haengguk.wavespace.repositories.RatingCount;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class RatingDistributionTests {

    @Test
    void 항상_0_5부터_5_0까지_10칸을_오름차순으로_채운다() {
        RatingDistribution distribution = RatingDistribution.from(List.of());

        assertThat(distribution.buckets()).hasSize(10);
        assertThat(distribution.buckets()).extracting(RatingBucketDto::rating)
                .extracting(BigDecimal::toPlainString)
                .containsExactly("0.5", "1.0", "1.5", "2.0", "2.5", "3.0", "3.5", "4.0", "4.5", "5.0");
        assertThat(distribution.buckets()).extracting(RatingBucketDto::count).containsOnly(0L);
        assertThat(distribution.total()).isZero();
        assertThat(distribution.average()).isZero();
    }

    @Test
    void 반_단위_정수를_5점_척도로_바꿔_평균을_소수_첫째_자리로_반올림한다() {
        // 5.0 두 명, 3.5 한 명, 0.5 한 명 = (10 + 10 + 7 + 1) / 4 / 2 = 3.5
        RatingDistribution distribution = RatingDistribution.from(List.of(
                new RatingCount((byte) 10, 2L), new RatingCount((byte) 7, 1L), new RatingCount((byte) 1, 1L)));

        assertThat(distribution.total()).isEqualTo(4);
        assertThat(distribution.average()).isEqualTo(3.5);
        assertThat(distribution.buckets().get(0).count()).isEqualTo(1);
        assertThat(distribution.buckets().get(6).count()).isEqualTo(1);
        assertThat(distribution.buckets().get(9).count()).isEqualTo(2);

        // 합 13 / 3 / 2 = 2.166... → 2.2
        assertThat(RatingDistribution.from(List.of(
                new RatingCount((byte) 5, 1L), new RatingCount((byte) 4, 2L)))
                .average()).isEqualTo(2.2);
    }
}
