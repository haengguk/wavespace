package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

// 디깅 대표곡 수집 설정. iTunes·MusicBrainz·ListenBrainz 호출 간격은 기존 배치 호출기와 공유
@ConfigurationProperties("app.dig.pool")
public record DigPoolProperties(
        // 아티스트 사진 05:00 직후. 사진 수집이 채운 MBID로 비슷한 아티스트까지 이어 가기 위한 순서
        @DefaultValue("0 15 5 * * *") String cron,
        // 이 기간 안에 높게 평가·대표 픽·나중에 듣기에 담긴 아티스트가 시드
        @DefaultValue("30") int seedDays,
        @DefaultValue("30") int maxSeeds,
        // 시드의 MBID 확인(사진 수집 한 명분)과 비슷한 아티스트 수집의 실행당 상한. 둘 다 초당 1회 한도의 API
        @DefaultValue("10") int maxSeedMediaLookups,
        @DefaultValue("10") int maxSeedSimilarLookups,
        // 실행당 대표곡을 모을 아티스트 수 상한. iTunes 호출 하나가 최대 10명
        @DefaultValue("60") int maxArtists,
        @DefaultValue("30d") Duration foundRecheck,
        @DefaultValue("14d") Duration noneRecheck,
        // 아티스트 화면에서 시작한 디깅과 높은 평가·담기 직후의 즉시 수집. 큐 크기는 아티스트 화면 쪽
        @DefaultValue("true") boolean onDemandEnabled,
        @DefaultValue("10m") Duration onDemandCooldown,
        @DefaultValue("100") int onDemandQueueCapacity,
        // 대표곡은 이미 모았지만 레이블·유통사를 아직 읽지 않은 아티스트를 실행마다 이만큼 보충. iTunes 호출 하나가 최대 10명.
        // 높은 평가·담기 직후 수집은 레이블을 건너뛰고 한 명당 최대 11명을 새로 남김
        @DefaultValue("300") int maxLabelArtists,
        // 공식 안내가 없는 구형 장르 피드라 운영 중에 끌 수 있게 둠. 꺼도 저장된 목록은 그대로
        @DefaultValue("true") boolean genreTopEnabled,
        // 높은 평가·담기로 부르는 즉시 수집의 iTunes 호출 간격. 분당 약 20회 한도의 절반을 검색·미리듣기 몫으로 남김.
        // 카탈로그 배치 간격보다 짧으면 배치 간격을 씀
        @DefaultValue("6s") Duration backgroundInterval,
        // 그 즉시 수집이 기다릴 수 있는 아티스트 수. 넘치면 가장 오래된 것을 새벽 배치에 맡김
        @DefaultValue("20") int backgroundCapacity) {
}
