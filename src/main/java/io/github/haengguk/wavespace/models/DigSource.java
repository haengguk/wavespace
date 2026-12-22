package io.github.haengguk.wavespace.models;

// 디깅 카드가 나온 후보 소스. 값은 dig_feedback.source의 CHECK 목록에서 가져옴.
// CHECK 목록의 CONCERT_ARTIST는 기획에서 뺀 소스라 쓰지 않음(이미 적용된 마이그레이션이라 목록은 그대로)
public enum DigSource {
    SIMILAR_ARTIST,
    KNOWN_ARTIST,
    FRIEND_RATING,
    LIST_NEIGHBOR,
    GENRE_TOP,
    GENRE_CHART,
    GENRE_CATALOG,
    CHART,
    // 시드와 같은 레이블·유통사 아티스트. 아티스트 시드의 대체 출처와 국내 몫에서 나옴
    LABEL_MATE,
    // 아티스트 시드 전용 대체 출처. 시드의 곡을 높게 평가한 다른 사람들이 높게 평가한 곡
    FAN_RATING,
    // 팔로우하지 않은 취향 이웃이 아주 높게 평가한 곡. 근거의 사람에 취향 일치 퍼센트
    TASTE_NEIGHBOR,
    // 시드와 Apple 하위 장르가 같은 아티스트. 순위가 근거가 아니라 장르 인기곡(GENRE_TOP)과 구분
    SUBGENRE_ARTIST,
    // 아티스트 시드 전용. 시드와 비슷한 아티스트가 비슷하다고 꼽은 아티스트(한 다리 건넌 아티스트)
    SIMILAR_OF_SIMILAR
}
