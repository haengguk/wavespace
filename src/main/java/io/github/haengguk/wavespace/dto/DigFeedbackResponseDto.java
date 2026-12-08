package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.DigAction;

public record DigFeedbackResponseDto(Long itunesTrackId, DigAction action) {
}
