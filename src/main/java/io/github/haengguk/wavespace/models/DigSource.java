package io.github.haengguk.wavespace.models;

// 디깅 카드가 나온 후보 소스. 값은 dig_feedback.source의 CHECK 목록과 같음
public enum DigSource {
    SIMILAR_ARTIST,
    KNOWN_ARTIST,
    FRIEND_RATING,
    LIST_NEIGHBOR,
    GENRE_TOP,
    CONCERT_ARTIST,
    GENRE_CHART,
    GENRE_CATALOG,
    CHART
}
