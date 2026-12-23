package io.github.haengguk.wavespace.models;

// 후보를 알게 된 곳
public enum ArtistCandidateOrigin {
    // Apple 하위 장르 인기곡 피드
    GENRE_FEED,
    // 위키데이터의 한국 아티스트
    WIKIDATA,
    // 저장소의 직접 고른 명단
    PICKED,
    // 비슷한 아티스트 목록에 이름만 있던 팀
    SIMILAR
}
