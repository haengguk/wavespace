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
    CHART,
    // 아티스트 시드 전용 대체 출처. 시드와 같은 레이블·유통사 아티스트
    LABEL_MATE,
    // 아티스트 시드 전용 대체 출처. 시드의 곡을 높게 평가한 다른 사람들이 높게 평가한 곡
    FAN_RATING
}
