package io.github.haengguk.wavespace.models;

public enum MbidSource {
    // 위키데이터 MusicBrainz 아티스트 ID 속성(P434)
    WIKIDATA,
    // MusicBrainz에 등록된 Apple Music 아티스트 링크 관계
    MUSICBRAINZ_URL,
    // MusicBrainz 이름 검색 결과 가운데 음반 제목이 우리 곡·앨범과 겹치는 아티스트
    MUSICBRAINZ_NAME,
    // 배치가 덮어쓰지 않는 수동 지정 값
    MANUAL
}
