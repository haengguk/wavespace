package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.User;

import java.math.BigDecimal;
import java.time.LocalDateTime;

// 곡·앨범·아티스트를 평가한 사람. 공개해도 되는 값만 담음
public record RaterResponseDto(Long id, String username, String avatarPath, boolean operator, BigDecimal rating,
        LocalDateTime ratedAt) {

    public static RaterResponseDto from(Review review) {
        User rater = review.getUser();
        return new RaterResponseDto(rater.getId(), rater.getUsername(), rater.getAvatarPath(), rater.isOperator(),
                review.getRating(), review.getCreatedAt());
    }
}
