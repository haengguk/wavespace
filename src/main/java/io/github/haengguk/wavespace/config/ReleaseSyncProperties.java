package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

// 신보 수집 설정. iTunes 호출 간격은 카탈로그 배치(itunesBatchCaller)와 공유
@ConfigurationProperties("app.catalog.releases")
public record ReleaseSyncProperties(
        // 카탈로그 배치(app.catalog.sync.enabled)도 켜져 있어야 실행
        @DefaultValue("false") boolean enabled,
        // 차트 04:00·재검증 04:30 뒤, 아티스트 사진 05:00 앞
        @DefaultValue("0 45 4 * * *") String cron,
        // 발매일이 빈 기존 앨범 채우기의 실행당 lookup 호출 상한. 호출 하나가 최대 50개
        @DefaultValue("10") int backfillMaxCalls,
        // 스토어에서 찾지 못한 앨범의 재조회 간격
        @DefaultValue("7") int backfillRetryDays,
        // 실행당 최근 앨범을 확인할 아티스트 수 상한. 호출 하나가 최대 10명
        @DefaultValue("120") int maxArtists,
        // 같은 아티스트의 재확인 간격
        @DefaultValue("3") int recheckDays,
        // 신보로 저장하는 발매일 범위. 아티스트 전체 디스코그래피는 저장하지 않음
        @DefaultValue("60") int windowDays,
        // 이 기간 안에 리뷰가 달린 아티스트가 순회 대상
        @DefaultValue("180") int reviewDays) {
}
