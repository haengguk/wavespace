package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

// 디깅 취향 반영 설정. 담은 아티스트를 다음 판의 시드로 쓰는 몫과 거듭 넘긴 아티스트를 쉬게 하는 기준.
// 자리·장수·횟수와 쉬는 기간은 0이면 그 기능만 꺼짐
@ConfigurationProperties("app.dig.preference")
public record DigPreferenceProperties(
        // 시드 중 디깅에서 담은 아티스트 전용 자리. 0이면 전용 자리와 최소 장수 없이 평가 → 최애 → 나중에 듣기·담기 순
        @DefaultValue("4") int savedSeeds,
        // 전용 자리 중 최근에 담은 순으로 고르는 수. 나머지는 여러 곡을 담은 아티스트부터
        @DefaultValue("2") int savedRecentSeeds,
        // 여러 곡을 담았는지 세는 기간
        @DefaultValue("90") int savedRepeatDays,
        // 비슷한 아티스트 카드 중 담기 쪽 시드에서 먼저 채울 장수(12장 기준)
        @DefaultValue("2") int savedMinCards,
        // 이만큼 서로 다른 곡을 넘긴 아티스트를 쉬게 함
        @DefaultValue("2") int skipRestCount,
        // 넘긴 곡을 세는 기간. rest-days가 더 길어도 쉬는 기간은 이 안에서 끝남
        @DefaultValue("90") int skipWindowDays,
        // 마지막으로 넘긴 날부터 쉬는 기간
        @DefaultValue("30") int restDays,
        // 담는 즉시 그 아티스트 주변 곡 수집. false면 새벽 배치에 맡김
        @DefaultValue("true") boolean collectOnSave) {

    // 한 사람의 시드 수. 평가 쪽과 담기 쪽을 합친 자리
    public static final int MAX_SEEDS = 10;

    // saved-recent-seeds가 saved-seeds보다 큰 값은 허용. saved-seeds만 0이나 1로 줄여도 시작이 막히지 않도록 쓰는 쪽에서 맞춤
    public DigPreferenceProperties {
        if (savedSeeds < 0 || savedSeeds > MAX_SEEDS || savedRecentSeeds < 0 || savedMinCards < 0
                || skipRestCount < 0 || restDays < 0) {
            throw new IllegalArgumentException("app.dig.preference: saved-seeds는 0~" + MAX_SEEDS
                    + ", saved-recent-seeds·saved-min-cards·skip-rest-count·rest-days는 0 이상이어야 합니다.");
        }
        if (savedRepeatDays < 1 || skipWindowDays < 1) {
            throw new IllegalArgumentException(
                    "app.dig.preference: saved-repeat-days·skip-window-days는 1 이상이어야 합니다.");
        }
    }
}
