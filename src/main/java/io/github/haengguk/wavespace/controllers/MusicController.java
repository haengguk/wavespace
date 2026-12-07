package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ItunesResponseDto;
import io.github.haengguk.wavespace.dto.YoutubeVideoResponse;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.services.YoutubeService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/music")
public class MusicController {

    private final MusicSearchService musicSearchService;
    private final YoutubeService youtubeService;

    public MusicController(MusicSearchService musicSearchService,
            YoutubeService youtubeService) {
        this.musicSearchService = musicSearchService;
        this.youtubeService = youtubeService;
    }

    @GetMapping("/search")
    public ResponseEntity<List<ItunesResponseDto.ItunesResultDto>> search(
            @RequestParam("term") String term,
            @RequestParam(value = "type", required = false) String type) {
        List<ItunesResponseDto.ItunesResultDto> results = musicSearchService.searchMusic(term, type);
        return ResponseEntity.ok(results);
    }

    @GetMapping("/youtube-video")
    public ResponseEntity<YoutubeVideoResponse> getYoutubeVideoId(@RequestParam("term") String term) {
        String videoId = youtubeService.searchVideoId(term);
        if (videoId == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(new YoutubeVideoResponse(videoId));
    }
}
