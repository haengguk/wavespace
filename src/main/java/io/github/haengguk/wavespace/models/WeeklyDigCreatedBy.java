package io.github.haengguk.wavespace.models;

// 주간 디깅 묶음을 만든 계기. BATCH는 월요일 배치, OPEN은 묶음이 없는 사용자가 이번 주 탭을 열었을 때,
// HOME은 홈 머리가 탭을 열기 전에 미리 만들었을 때
public enum WeeklyDigCreatedBy {
    BATCH,
    OPEN,
    HOME
}
