package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;
import java.util.List;

// 카탈로그 배치 설정. 로컬과 테스트의 기본값은 꺼짐이다.
@ConfigurationProperties("app.catalog.sync")
public record CatalogSyncProperties(
        @DefaultValue("false") boolean enabled,
        @DefaultValue({"KR", "US"}) List<String> countries,
        @DefaultValue("100") int chartLimit,
        // iTunes는 분당 약 20회로 제한되고 사용자 검색과 같은 IP를 쓰므로 호출 사이에 여유를 둔다.
        @DefaultValue("3s") Duration minInterval,
        @DefaultValue("5s") Duration baseBackoff,
        @DefaultValue("3") int maxRetries,
        // Retry-After가 이보다 길면 기다리지 않고 이번 실행을 접는다.
        @DefaultValue("60s") Duration maxWait,
        @DefaultValue("0 0 4 * * *") String chartCron,
        @DefaultValue("Asia/Seoul") String zone,
        @DefaultValue("0 30 4 * * *") String revalidateCron,
        // 재검증 한 번에 보낼 lookup 호출 수 상한. 호출 하나가 최대 50곡이다.
        @DefaultValue("10") int revalidateMaxCalls,
        // 차트 동기화 뒤에 새로 생긴 아티스트의 사진을 찾는다.
        @DefaultValue("0 0 5 * * *") String artistImageCron) {
}
