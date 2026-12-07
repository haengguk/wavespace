package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.RankingResponseDto;
import io.github.haengguk.wavespace.services.RankingService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class RankingController {

    private static final String DEFAULT_PAGE_SIZE = "" + RankingService.DEFAULT_PAGE_SIZE;

    private final RankingService rankingService;

    public RankingController(RankingService rankingService) {
        this.rankingService = rankingService;
    }

    @GetMapping("/api/rankings")
    public RankingResponseDto getRankings(
            @RequestParam("type") String type,
            @RequestParam(value = "sort", required = false) String sort,
            @RequestParam(value = "year", required = false) Integer year,
            @RequestParam(value = "decade", required = false) Integer decade,
            @RequestParam(value = "genre", required = false) String genre,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = DEFAULT_PAGE_SIZE) int size) {
        return rankingService.getRankings(type, sort, year, decade, genre, page, size);
    }
}
