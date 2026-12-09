package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

// 주간 디깅 설정
@ConfigurationProperties("app.dig.weekly")
public record DigWeeklyProperties(
        @DefaultValue("15") int size,
        // 고른 곡이 이보다 적으면 묶음을 만들지 않음
        @DefaultValue("5") int minSize,
        // 최근 이 주 수만큼의 지난 묶음에 있던 곡은 새 묶음에 다시 넣지 않음
        @DefaultValue("4") int excludeWeeks) {

    // weekly_dig_items.position의 CHECK 상한
    public static final int MAX_SIZE = 20;

    public DigWeeklyProperties {
        if (size < 1 || size > MAX_SIZE || minSize < 1 || minSize > size || excludeWeeks < 0) {
            throw new IllegalArgumentException(
                    "app.dig.weekly: size는 1~" + MAX_SIZE + ", min-size는 1~size, exclude-weeks는 0 이상이어야 합니다.");
        }
    }
}
