package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

// 주간 디깅 설정. 배치는 외부 호출 없이 DB만 써서 카탈로그 배치와 따로 켜고 끔
@ConfigurationProperties("app.dig.weekly")
public record DigWeeklyProperties(
        @DefaultValue("15") int size,
        // 고른 곡이 이보다 적으면 묶음을 만들지 않음
        @DefaultValue("5") int minSize,
        // 최근 이 주 수만큼의 지난 묶음에 있던 곡은 새 묶음에 다시 넣지 않음
        @DefaultValue("4") int excludeWeeks,
        @DefaultValue("true") boolean enabled,
        // 대표곡 수집(05:15)과 공연 동기화(05:30) 뒤. 시간대는 Asia/Seoul
        @DefaultValue("0 0 6 * * MON") String cron,
        // 이 기간 안에 방문한 회원만 배치가 미리 만들고, 나머지는 이번 주 탭을 열 때 만듦
        @DefaultValue("30") int visitDays,
        // 이보다 오래된 묶음은 배치가 지움. 다시 넣지 않는 기간(exclude-weeks)보다 짧을 수 없음
        @DefaultValue("12") int retentionWeeks,
        // 실행당 미리 만들 회원 상한. 넘는 회원은 탭을 열 때 만듦
        @DefaultValue("500") int maxUsers) {

    // weekly_dig_items.position의 CHECK 상한
    public static final int MAX_SIZE = 20;

    public DigWeeklyProperties {
        if (size < 1 || size > MAX_SIZE || minSize < 1 || minSize > size || excludeWeeks < 0) {
            throw new IllegalArgumentException(
                    "app.dig.weekly: size는 1~" + MAX_SIZE + ", min-size는 1~size, exclude-weeks는 0 이상이어야 합니다.");
        }
        if (visitDays < 1 || retentionWeeks < excludeWeeks || maxUsers < 1) {
            throw new IllegalArgumentException(
                    "app.dig.weekly: visit-days·max-users는 1 이상, retention-weeks는 exclude-weeks 이상이어야 합니다.");
        }
    }
}
