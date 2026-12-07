package io.github.haengguk.wavespace.repositories;

// 다이어리 행에 붙일 사용자의 현재 리뷰 요약. targetId는 곡 또는 앨범의 내부 id. 본문은 길어서 읽지 않고 있는지만 확인
public record ListenedReview(Long targetId, Long reviewId, byte ratingHalf, boolean hasText) {
}
