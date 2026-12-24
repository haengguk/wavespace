package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

// 같은 곡 묶기 점검 작업 설정. 외부 호출 없이 DB만 써서 카탈로그 배치와 따로 켜고 끔
@ConfigurationProperties("app.song-versions")
public record SongVersionProperties(
        @DefaultValue("true") boolean syncEnabled,
        // 곡을 새로 넣는 작업(02:00~05:15)과 재검증(04:30) 뒤, 주간 디깅(월요일 06:00) 앞. 시간대는 Asia/Seoul
        @DefaultValue("0 50 5 * * *") String syncCron) {
}
