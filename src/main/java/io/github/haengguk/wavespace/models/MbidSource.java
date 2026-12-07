package io.github.haengguk.wavespace.models;

public enum MbidSource {
    // 위키데이터 MusicBrainz 아티스트 ID 속성(P434)
    WIKIDATA,
    // MusicBrainz에 등록된 Apple Music 아티스트 링크 관계
    MUSICBRAINZ_URL,
    // 배치가 덮어쓰지 않는 수동 지정 값
    MANUAL
}
