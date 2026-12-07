package io.github.haengguk.wavespace.dto;

// 저장된 곡 리뷰로 만든 아티스트 통계. 리뷰가 없으면 평균은 0이다.
public record ArtistStatsResponseDto(long reviewCount, double averageRating, int trackCount) {
}
