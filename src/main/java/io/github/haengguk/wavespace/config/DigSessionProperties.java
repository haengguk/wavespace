package io.github.haengguk.wavespace.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.util.List;

// 디깅 세션 조립 설정. 대표곡 비율은 한 아티스트에서 고를 곡을 1~2위 대표곡에서 뽑을 확률
@ConfigurationProperties("app.dig.session")
public record DigSessionProperties(
        @DefaultValue("0.5") double featuredRatioUnknown,
        @DefaultValue("0.2") double featuredRatioKnown,
        // 직접 고르기. 새로운 곡은 수록곡 쪽으로, 친숙한 곡은 아는 아티스트의 대표곡 쪽으로
        @DefaultValue("0.4") double featuredRatioUnknownNew,
        @DefaultValue("0.7") double featuredRatioKnownFamiliar,
        // 같은 유통사만으로도 아티스트 시드의 대체 출처로 쓰는 국내 인디 전문 유통사. 큰 유통사는 장르가 섞여 넣지 않음
        @DefaultValue({"POCLANOS", "mixtape.so"}) List<String> indieDistributors,
        // 국내 발매 앨범의 저작권 표기에 주로 적히는 국내 유통사·큰 레이블. 한글 표기가 없어도 국내로 보고,
        // 레이블 칸에 적혀도 장르가 섞여 인디 유통사가 아니면 같은 레이블 근거로 쓰지 않음
        @DefaultValue({"POCLANOS", "mixtape.so", "YG PLUS", "Kakao Entertainment", "Kakao M", "LOEN Entertainment",
                "Genie Music", "Genie Music Corporation", "KT Music", "NHN Bugs", "NHN Bugs Corp", "Dreamus",
                "Dreamus Company", "STONE MUSIC", "Stone Music Entertainment", "CJ E&M", "CJ ENM", "THE VAULT", "MOAH",
                "Mirrorball Music", "Danal Entertainment", "Sony Music Entertainment Korea", "Warner Music Korea"})
        List<String> domesticLabels,
        // 비슷한 아티스트 목록에서 몇 번째까지 쓰는지. 카드 후보, 대표곡 수집 대상, 담은 시드 조건이 같은 값을 써야
        // 쓸 곡 없는 아티스트가 시드 자리를 차지하지 않음
        @DefaultValue("30") int similarLinkLimit,
        // 비슷한 아티스트 몫 안에서 국내 시드로 먼저 채울 장수(12장 기준). 국내 시드가 더 적으면 그 수까지만. 0이면 끔
        @DefaultValue("2") int domesticCards,
        // 장르 인기곡 자리에 시드와 하위 장르가 같은 아티스트를 먼저 쓸지. false면 장르 인기곡만
        @DefaultValue("true") boolean subgenreEnabled) {

    // artist_similars에 저장하는 순위 상한
    public static final int MAX_SIMILAR_LINKS = 30;

    public DigSessionProperties {
        if (similarLinkLimit < 1 || similarLinkLimit > MAX_SIMILAR_LINKS) {
            throw new IllegalArgumentException(
                    "app.dig.session: similar-link-limit는 1~" + MAX_SIMILAR_LINKS + "이어야 합니다.");
        }
        if (domesticCards < 0) {
            throw new IllegalArgumentException("app.dig.session: domestic-cards는 0 이상이어야 합니다.");
        }
    }
}
