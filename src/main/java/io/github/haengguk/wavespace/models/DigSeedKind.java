package io.github.haengguk.wavespace.models;

// 추천 근거가 된 시드 아티스트를 알게 된 경로. DIG_SAVE는 디깅에서 담은 곡, SEED는 아티스트 화면에서 고른 시드
public enum DigSeedKind {
    RATING,
    PICK,
    LISTEN_LATER,
    DIG_SAVE,
    SEED
}
