package io.github.haengguk.wavespace.repositories;

// 사용자별 개수 집계 한 줄(리뷰 수, 팔로워 수 등)
public record UserCount(Long userId, long count) {
}
