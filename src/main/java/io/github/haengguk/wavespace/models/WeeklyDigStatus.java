package io.github.haengguk.wavespace.models;

// READY는 남은 곡이 있음, DONE은 모두 판단함, NONE은 이번 주 묶음이 아직 없거나 후보가 모자라 만들지 않음
public enum WeeklyDigStatus {
    READY,
    DONE,
    NONE
}
