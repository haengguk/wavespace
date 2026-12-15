package io.github.haengguk.wavespace.models;

// READY는 같이 평가한 아티스트가 최소 겹침 이상, NOT_ENOUGH는 1팀 이상이지만 모자람, NONE은 겹침이 없거나 자기 자신
public enum TasteMatchStatus {
    READY,
    NOT_ENOUGH,
    NONE
}
