package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReviewTargetType;

public record ProfilePickRequestDto(Integer position, ReviewTargetType type, Long itunesId) {
}
