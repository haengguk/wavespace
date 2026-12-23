package io.github.haengguk.wavespace.models;

import lombok.Getter;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

// 선호 장르. iTunes 장르명은 소문자로 비교하며 영문과 한국 스토어 표기를 함께 둔다.
@Getter
public enum PreferredGenre {
    KPOP("K-Pop", List.of("K-Pop", "케이팝")),
    // 두 스토어의 이름이 같음. Anime와 Enka는 묶지 않음
    JPOP("J-Pop", List.of("J-Pop")),
    POP("팝", List.of("Pop", "팝")),
    HIPHOP("힙합/랩", List.of("Hip-Hop/Rap", "Hip-Hop", "Rap", "힙합/랩")),
    RNB("R&B/소울", List.of("R&B/Soul", "Soul", "R&B/소울", "소울")),
    ROCK("록", List.of("Rock", "Hard Rock", "록", "하드 록")),
    ALTERNATIVE("얼터너티브/인디", List.of("Alternative", "Indie Rock", "Indie Pop", "Korean Indie", "얼터너티브", "인디")),
    ELECTRONIC("일렉트로닉/댄스", List.of("Electronic", "Dance", "House", "일렉트로닉", "댄스")),
    BALLAD("발라드", List.of("Ballad", "발라드")),
    JAZZ("재즈", List.of("Jazz", "재즈")),
    CLASSICAL("클래식", List.of("Classical", "클래식")),
    SOUNDTRACK("OST", List.of("Soundtrack", "Original Score", "OST", "사운드트랙")),
    FOLK("포크/어쿠스틱", List.of("Folk", "Singer/Songwriter", "Country", "포크", "싱어송라이터", "컨트리"));

    private final String label;
    private final List<String> itunesGenres;

    // 화면에서 고를 수 있는 장르. 발라드는 그렇게 분류된 곡이 한 곡도 없어 골라도 다른 장르 곡만 나오므로 제외.
    // 예전에 고른 회원의 저장값을 읽을 수 있도록 상수는 유지
    public static List<PreferredGenre> selectable() {
        return Arrays.stream(values()).filter(PreferredGenre::isSelectable).toList();
    }

    public boolean isSelectable() {
        return this != BALLAD;
    }

    public static Optional<PreferredGenre> findByCode(String code) {
        for (PreferredGenre genre : values()) {
            if (genre.name().equals(code)) {
                return Optional.of(genre);
            }
        }
        return Optional.empty();
    }

    // iTunes 장르명이 묶이는 선호 장르
    public static Optional<PreferredGenre> findByItunesGenre(String itunesGenre) {
        return Arrays.stream(values())
                .filter(genre -> genre.itunesGenres.stream().anyMatch(name -> name.equalsIgnoreCase(itunesGenre)))
                .findFirst();
    }

    // 화면에 보일 장르 이름. 위 장르에 묶이지 않는 장르는 iTunes 이름 그대로, 비어 있으면 null
    public static String labelOf(String itunesGenre) {
        if (itunesGenre == null || itunesGenre.isBlank()) {
            return null;
        }
        return findByItunesGenre(itunesGenre).map(PreferredGenre::getLabel).orElse(itunesGenre);
    }

    PreferredGenre(String label, List<String> itunesGenres) {
        this.label = label;
        this.itunesGenres = itunesGenres;
    }
}
