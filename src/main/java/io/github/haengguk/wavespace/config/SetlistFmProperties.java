package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

// setlist.fm API 설정. 키 공유 금지라 환경 변수로만 주입하고, 비어 있으면 세트리스트 기능을 숨김
@ConfigurationProperties("app.setlistfm")
public record SetlistFmProperties(
        @DefaultValue("") String apiKey,
        // 공식 한도가 없어 흔히 쓰는 초당 2회에 맞춤
        @DefaultValue("500ms") Duration minInterval,
        // 실제 한도(하루 1,440회로 알려짐)보다 낮게 둠
        @DefaultValue("1000") int dailyBudget,
        // 429·503을 받은 뒤 호출을 멈추는 시간. 그동안은 캐시만 사용
        @DefaultValue("10m") Duration pauseAfterThrottle) {

    public boolean configured() {
        return apiKey != null && !apiKey.isBlank();
    }
}
