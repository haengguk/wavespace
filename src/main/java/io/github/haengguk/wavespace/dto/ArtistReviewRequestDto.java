package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.validation.HalfStarRating;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

// 아티스트는 들은 날짜가 없어 별점·제목·본문만
@Getter
@Setter
public class ArtistReviewRequestDto {

    @NotNull
    @HalfStarRating
    private BigDecimal rating;

    @Size(max = 100, message = "제목은 100자 이내로 입력해주세요.")
    private String headline;

    @Size(max = 3000, message = "리뷰는 3000자 이내로 입력해주세요.")
    private String comment;
}
