package io.github.haengguk.wavespace.validation;

import io.github.haengguk.wavespace.models.RatingScale;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

import java.math.BigDecimal;

public class HalfStarRatingValidator implements ConstraintValidator<HalfStarRating, BigDecimal> {

    // 누락 검사는 @NotNull이 맡음
    @Override
    public boolean isValid(BigDecimal value, ConstraintValidatorContext context) {
        return value == null || RatingScale.isValid(value);
    }
}
