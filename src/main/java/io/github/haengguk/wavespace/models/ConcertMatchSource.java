package io.github.haengguk.wavespace.models;

public enum ConcertMatchSource {
    // 출연진 항목과 별칭이 정확히 일치
    CAST,
    // 공연명에 별칭 포함
    TITLE,
    MANUAL
}
