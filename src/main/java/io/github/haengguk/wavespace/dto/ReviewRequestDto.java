package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.validation.HalfStarRating;
import io.micrometer.common.lang.Nullable;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
public class ReviewRequestDto {

    // 곡이 아직 없을 때 저장할 정보
    @NotNull
    private Long itunesTrackId;
    private String title;
    private String artist;
    private String album;
    private String imageUrl;
    private int releaseYear;
    private String genre;

    // 리뷰 내용
    @NotNull
    @HalfStarRating
    private BigDecimal rating;

    @Size(max = 100, message = "제목은 100자 이내로 입력해주세요.")
    private String headline;

    @Nullable
    @Size(max = 3000, message = "리뷰는 3000자 이내로 입력해주세요.")
    private String comment;

    // 함께 남길 들은 기록. 날짜가 있으면 리뷰와 같은 트랜잭션에서 기록
    private LocalDate listenedOn;
    private boolean relisten;
}
