package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;
import java.util.List;

// KOPIS 공연 동기화 배치 설정. 로컬과 테스트의 기본값은 꺼짐
@ConfigurationProperties("app.concert.sync")
public record ConcertSyncProperties(
        @DefaultValue("false") boolean enabled,
        // KOPIS 장르 코드. CCCD는 대중음악
        @DefaultValue("CCCD") List<String> genres,
        @DefaultValue("90") int pastDays,
        @DefaultValue("180") int futureDays,
        // 목록 조회 한 번의 기간 상한(31일)
        @DefaultValue("31") int windowDays,
        // 상세와 시설 조회를 합친 실행당 상한. 초기 적재는 며칠에 나눠 진행
        @DefaultValue("500") int maxDetailCallsPerRun,
        @DefaultValue("90d") Duration venueRecheck,
        // 05:00 아티스트 사진 수집 뒤. 그날 새로 들어온 별칭을 매칭에 반영
        @DefaultValue("0 30 5 * * *") String cron,
        @DefaultValue("Asia/Seoul") String zone) {
}
