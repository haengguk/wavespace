package io.github.haengguk.wavespace.repositories;

// 여러 아티스트의 직접 평가 집계를 한 번에 읽을 때의 한 줄. 평가가 없는 아티스트는 결과에 없음
public record ArtistReviewStats(Long artistId, long reviewCount, Double averageHalf) {

    // 반 단위 평균을 5점 척도로 환산
    public Double averageRating() {
        return averageHalf == null ? null : averageHalf / 2;
    }
}
