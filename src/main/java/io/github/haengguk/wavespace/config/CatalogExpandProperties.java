package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.util.List;

// 곡 풀 확장 설정. iTunes·위키데이터 호출 간격은 기존 배치 호출기와 공유
@ConfigurationProperties("app.catalog.expand")
public record CatalogExpandProperties(
        // 실행당 읽을 하위 장르 인기곡 피드 수. 공식 안내가 없는 구형 피드라 0으로 끌 수 있게 둠
        @DefaultValue("30") int feedsPerRun,
        // 이름·장르로 거르지 않을 iTunes 아티스트 ID. 이름이 잡음과 같은 실제 아티스트용
        @DefaultValue List<Long> allowedArtistIds) {

    public CatalogExpandProperties {
        require(feedsPerRun >= 0, "feeds-per-run은 0 이상이어야 합니다.");
        require(allowedArtistIds.stream().allMatch(id -> id > 0), "allowed-artist-ids는 양수여야 합니다.");
        allowedArtistIds = List.copyOf(allowedArtistIds);
    }

    private static void require(boolean valid, String message) {
        if (!valid) {
            throw new IllegalArgumentException("app.catalog.expand: " + message);
        }
    }
}
