package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.PreferredGenreResponseDto;
import io.github.haengguk.wavespace.models.PreferredGenre;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Arrays;
import java.util.List;

@RestController
@RequestMapping("/api/genres")
public class PreferredGenreController {

    @GetMapping("/preferred")
    public List<PreferredGenreResponseDto> getPreferredGenres() {
        return Arrays.stream(PreferredGenre.values()).map(PreferredGenreResponseDto::from).toList();
    }
}
