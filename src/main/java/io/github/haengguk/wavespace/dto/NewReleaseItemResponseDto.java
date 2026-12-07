package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.RecordType;

import java.time.LocalDate;

// ratingCount는 발매일 이후 이 앨범과 수록곡에 남긴 평가 수(화제순 기준).
// averageRating은 앨범 자체 평가의 평균이며 앨범 평가가 없으면 null. chartRank는 오늘 KR 앨범 차트 순위, 차트 밖이면 null
public record NewReleaseItemResponseDto(
        Long itunesCollectionId,
        String title,
        String artist,
        String imageUrl,
        LocalDate releaseDate,
        RecordType recordType,
        String genre,
        int ratingCount,
        Double averageRating,
        Integer chartRank) {
}
