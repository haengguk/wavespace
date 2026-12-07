package io.github.haengguk.wavespace.models;

import java.math.BigDecimal;

// 소수 오차 없이 집계하도록 별점은 반 단위 정수(3.5점 = 7)로 저장하고, 5점 척도 변환은 이 경계에서만 수행
public final class RatingScale {

    public static final BigDecimal MIN = new BigDecimal("0.5");
    public static final BigDecimal MAX = new BigDecimal("5.0");
    private static final BigDecimal TWO = BigDecimal.valueOf(2);

    private RatingScale() {
    }

    // 0.5 단위 5점 척도 값을 반 단위 정수로 변환. 검증을 통과하지 못한 값은 ArithmeticException
    public static byte toHalf(BigDecimal rating) {
        return (byte) rating.multiply(TWO).intValueExact();
    }

    public static BigDecimal fromHalf(int half) {
        return BigDecimal.valueOf(half).divide(TWO).setScale(1);
    }

    public static boolean isValid(BigDecimal rating) {
        if (rating == null || rating.compareTo(MIN) < 0 || rating.compareTo(MAX) > 0) {
            return false;
        }
        return rating.multiply(TWO).stripTrailingZeros().scale() <= 0;
    }
}
