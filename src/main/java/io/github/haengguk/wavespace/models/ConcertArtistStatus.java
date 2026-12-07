package io.github.haengguk.wavespace.models;

public enum ConcertArtistStatus {
    CONFIRMED,
    // 규칙상 확신할 수 없는 후보. 화면에 노출하지 않음
    SUGGESTED,
    // 잘못된 연결로 판정. 다음 매칭에서 다시 붙지 않도록 보관
    REJECTED
}
