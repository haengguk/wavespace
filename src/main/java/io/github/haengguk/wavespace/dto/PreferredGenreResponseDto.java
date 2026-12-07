package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.PreferredGenre;

public record PreferredGenreResponseDto(String code, String label) {

    public static PreferredGenreResponseDto from(PreferredGenre genre) {
        return new PreferredGenreResponseDto(genre.name(), genre.getLabel());
    }
}
