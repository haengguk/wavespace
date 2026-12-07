package io.github.haengguk.wavespace.repositories;

public record ReviewStats(Long reviewCount, Double averageHalf) {

    // 반 단위 평균을 5점 척도로 환산. 리뷰가 없으면 null
    public Double averageRating() {
        return averageHalf == null ? null : averageHalf / 2;
    }
}
