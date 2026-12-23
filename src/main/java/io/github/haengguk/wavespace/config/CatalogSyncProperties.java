package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.services.ItunesClient;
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
        // 재검증 한 번에 보낼 lookup 호출 수 상한. 빠진 곡을 다시 조회하는 호출도 포함해 2 이상이어야 사라진 곡 확정 가능
        @DefaultValue("10") int revalidateMaxCalls,
        // 재검증 호출 하나에 묶는 곡 수. 되찾은 곡이 확인한 곡의 1%를 넘으면 100, 50으로 낮춤
        @DefaultValue("200") int revalidateBatchSize,
        // 차트 동기화 뒤에 새로 생긴 아티스트의 사진을 찾는다.
        @DefaultValue("0 0 5 * * *") String artistImageCron) {

    public CatalogSyncProperties {
        if (revalidateBatchSize < 1 || revalidateBatchSize > ItunesClient.MAX_LOOKUP_SIZE) {
            throw new IllegalArgumentException("app.catalog.sync: revalidate-batch-size는 1~"
                    + ItunesClient.MAX_LOOKUP_SIZE + "이어야 합니다.");
        }
    }
}
