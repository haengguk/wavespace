package io.github.haengguk.wavespace.repositories;

public record ReviewStats(Long reviewCount, Double averageHalf) {

    // 반 단위 평균을 5점 척도로 환산. 리뷰가 없으면 null
    public Double averageRating() {
        return averageHalf == null ? null : averageHalf / 2;
    }

    // 곡 행에 저장하는 평균. Song.applyReviewStats와 같은 소수 첫째 자리 반올림
    public double storedAverage() {
        return averageHalf == null ? 0.0 : Math.round(averageRating() * 10.0) / 10.0;
    }
}
