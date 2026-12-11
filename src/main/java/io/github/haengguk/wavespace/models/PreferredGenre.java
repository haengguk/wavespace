package io.github.haengguk.wavespace.models;

import lombok.Getter;

import java.util.List;
import java.util.Optional;

// 선호 장르 선택지. iTunes 장르명은 소문자로 비교하며 영문과 한국 스토어 표기를 함께 둔다.
@Getter
public enum PreferredGenre {
    KPOP("K-Pop", List.of("K-Pop", "케이팝")),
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

    public static Optional<PreferredGenre> findByCode(String code) {
        for (PreferredGenre genre : values()) {
            if (genre.name().equals(code)) {
                return Optional.of(genre);
            }
        }
        return Optional.empty();
    }

    // 화면에 보일 장르 이름. 열두 가지에 묶이지 않는 장르는 iTunes 이름 그대로, 비어 있으면 null
    public static String labelOf(String itunesGenre) {
        if (itunesGenre == null || itunesGenre.isBlank()) {
            return null;
        }
        for (PreferredGenre genre : values()) {
            if (genre.itunesGenres.stream().anyMatch(itunesGenre::equalsIgnoreCase)) {
                return genre.label;
            }
        }
        return itunesGenre;
    }

    PreferredGenre(String label, List<String> itunesGenres) {
        this.label = label;
        this.itunesGenres = itunesGenres;
    }
}
