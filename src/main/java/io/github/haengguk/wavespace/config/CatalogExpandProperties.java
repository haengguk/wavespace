package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.models.PreferredGenre;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.scheduling.support.CronExpression;

import java.time.Duration;
import java.time.LocalTime;
import java.util.LinkedHashSet;
import java.util.List;

// 곡 풀 확장 설정. iTunes·위키데이터·ListenBrainz 호출 간격은 기존 배치 호출기와 공유
@ConfigurationProperties("app.catalog.expand")
public record CatalogExpandProperties(
        // 카탈로그 배치(app.catalog.sync.enabled)도 켜져 있어야 실행
        @DefaultValue("false") boolean enabled,
        @DefaultValue("0 0 2 * * *") String cron,
        // 이 시각부터 새 외부 호출을 시작하지 않음. 30분 동안은 수동 실행도 시작하지 않음
        @DefaultValue("02:50") LocalTime stopAt,
        // 실행 하나의 최대 시간. stopAt과 둘 중 먼저 오는 쪽에서 멈춤
        @DefaultValue("50m") Duration maxDuration,
        // 실행당 대표곡·레이블을 모을 아티스트 수와 그중 국내 몫. 한쪽이 모자라면 다른 쪽이 채움
        @DefaultValue("300") int artistsPerRun,
        @DefaultValue("90") int domesticPerRun,
        // 실행당 비슷한 아티스트를 받을 아티스트 수. ListenBrainz 호출 하나에 한 명
        @DefaultValue("100") int similarPerRun,
        // 실행당 읽을 하위 장르 인기곡 피드 수. 공식 안내가 없는 구형 피드라 0으로 끌 수 있게 둠
        @DefaultValue("30") int feedsPerRun,
        // 대표곡을 모은 아티스트가 이 수에 이르면 후보와 대표곡을 더 모으지 않음
        @DefaultValue("4200") int maxArtists,
        // 비슷한 아티스트 목록 몇 곳에 이름이 나와야 후보로 찾아볼지. 0이면 끔
        @DefaultValue("3") int similarMinMentions,
        // J-Pop 다음으로 한 명씩 번갈아 먼저 모을 선호 장르. 비우면 끔
        @DefaultValue({"JAZZ", "ELECTRONIC", "ROCK", "POP"}) List<PreferredGenre> boostedGenres,
        // 이름·장르로 거르지 않을 iTunes 아티스트 ID. 이름이 잡음과 같은 실제 아티스트용
        @DefaultValue List<Long> allowedArtistIds) {

    // 아티스트당 10곡이면 10만 곡
    static final int MAX_ARTISTS_LIMIT = 10_000;

    public CatalogExpandProperties {
        require(CronExpression.isValidExpression(cron), "cron 식이 올바르지 않습니다.");
        require(!maxDuration.isNegative() && !maxDuration.isZero(), "max-duration은 0보다 커야 합니다.");
        require(artistsPerRun >= 0, "artists-per-run은 0 이상이어야 합니다.");
        // 대표곡 수집을 0으로 끌 때는 국내 몫을 함께 바꾸지 않아도 됨
        require(domesticPerRun >= 0 && (artistsPerRun == 0 || domesticPerRun <= artistsPerRun),
                "domestic-per-run은 0 이상이고 artists-per-run을 넘지 않아야 합니다.");
        require(similarPerRun >= 0, "similar-per-run은 0 이상이어야 합니다.");
        require(maxArtists >= 1 && maxArtists <= MAX_ARTISTS_LIMIT,
                "max-artists는 1~" + MAX_ARTISTS_LIMIT + "이어야 합니다.");
        require(similarMinMentions >= 0, "similar-min-mentions는 0 이상이어야 합니다.");
        require(feedsPerRun >= 0, "feeds-per-run은 0 이상이어야 합니다.");
        require(allowedArtistIds.stream().allMatch(id -> id > 0), "allowed-artist-ids는 양수여야 합니다.");
        allowedArtistIds = List.copyOf(allowedArtistIds);
        boostedGenres = List.copyOf(new LinkedHashSet<>(boostedGenres));
    }

    private static void require(boolean valid, String message) {
        if (!valid) {
            throw new IllegalArgumentException("app.catalog.expand: " + message);
        }
    }
}
