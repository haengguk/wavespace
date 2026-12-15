package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.WeeklyDigItemState;

public record WeeklyDigItemDto(DigSongDto song, WeeklyDigItemState state) {
}
