package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ReviewTargetType;

public record MusicListItemRequestDto(ReviewTargetType type, Long itunesId, String note) {
}
