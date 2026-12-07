package io.github.haengguk.wavespace.models;

public enum CatalogStatus {
    ACTIVE,
    // 스토어에서 사라진 곡. 리뷰는 남기고 목록과 Apple 자산만 숨긴다.
    UNAVAILABLE,
    // 권리자나 Apple의 요청으로 내린 곡
    REMOVED
}
