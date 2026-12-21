package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.FeaturedSongsResponseDto;
import io.github.haengguk.wavespace.services.FeaturedSongService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class FeaturedSongController {

    private final FeaturedSongService featuredSongService;

    public FeaturedSongController(FeaturedSongService featuredSongService) {
        this.featuredSongService = featuredSongService;
    }

    @GetMapping("/api/songs/featured")
    public FeaturedSongsResponseDto getFeaturedSongs(@RequestParam(value = "size", defaultValue = "6") int size) {
        return featuredSongService.getFeaturedSongs(size);
    }
}
