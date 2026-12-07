package io.github.haengguk.wavespace.dto;

// count/of 비율. 분모가 10 미만이면 비율 대신 개수만 보이도록 ratio는 null
public record AdminStatsShareDto(long count, long of, Double ratio) {

    public static final int MIN_SAMPLE = 10;

    public static AdminStatsShareDto of(long count, long of) {
        return new AdminStatsShareDto(count, of, ratioOf(count, of));
    }

    public static Double ratioOf(double numerator, long denominator) {
        if (denominator < MIN_SAMPLE) {
            return null;
        }
        return Math.round(numerator / denominator * 1000) / 1000.0;
    }
}
