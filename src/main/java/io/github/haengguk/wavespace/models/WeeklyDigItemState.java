package io.github.haengguk.wavespace.models;

// 주간 디깅 곡 하나의 상태. 저장하지 않고 리뷰와 판단 기록에서 조회 때 계산.
// UNAVAILABLE은 남은 곡 가운데 미리듣기가 없거나 내려간 곡이라 카드로 낼 수 없는 곡
public enum WeeklyDigItemState {
    PENDING,
    SAVED,
    SKIPPED,
    RATED,
    UNAVAILABLE
}
