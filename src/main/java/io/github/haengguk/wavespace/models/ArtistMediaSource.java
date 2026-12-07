package io.github.haengguk.wavespace.models;

// 아티스트 사진·배너의 출처. DB 출처 칸에는 WIKIMEDIA·MANUAL만 두고 Fanart.tv 값은 전용 칸에 따로 저장
public enum ArtistMediaSource {
    WIKIMEDIA,
    FANART,
    // 배치가 덮어쓰지 않는 관리자 지정 값
    MANUAL
}
