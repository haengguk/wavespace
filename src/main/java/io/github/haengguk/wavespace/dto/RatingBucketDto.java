package io.github.haengguk.wavespace.dto;

import java.math.BigDecimal;

public record RatingBucketDto(BigDecimal rating, long count) {
}
