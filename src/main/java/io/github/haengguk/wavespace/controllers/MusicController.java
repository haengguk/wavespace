package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ArtistSearchResponseDto;
import io.github.haengguk.wavespace.dto.ItunesResponseDto;
import io.github.haengguk.wavespace.dto.MusicRatingsResponseDto;
import io.github.haengguk.wavespace.dto.YoutubeVideoResponse;
import io.github.haengguk.wavespace.security.ClientIpResolver;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.services.YoutubeService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/music")
public class MusicController {

    private final MusicSearchService musicSearchService;
    private final YoutubeService youtubeService;
    private final ClientIpResolver clientIpResolver;

    public MusicController(MusicSearchService musicSearchService,
            YoutubeService youtubeService,
            ClientIpResolver clientIpResolver) {
        this.musicSearchService = musicSearchService;
        this.youtubeService = youtubeService;
        this.clientIpResolver = clientIpResolver;
    }

    @GetMapping("/search")
    public ResponseEntity<List<ItunesResponseDto.ItunesResultDto>> search(
            @RequestParam("term") String term,
            @RequestParam(value = "type", required = false) String type) {
        List<ItunesResponseDto.ItunesResultDto> results = musicSearchService.searchMusic(term, type);
        return ResponseEntity.ok(results);
    }

    // 이름이 비슷한 iTunes 아티스트. 서비스에 저장된 이름만 찾는 /api/artists/search와 다름
    @GetMapping("/artists")
    public List<ArtistSearchResponseDto> searchArtists(@RequestParam("term") String term) {
        return musicSearchService.searchArtists(term);
    }

    @GetMapping("/ratings")
    public MusicRatingsResponseDto getRatings(
            @RequestParam(value = "trackIds", defaultValue = "") List<Long> trackIds,
            @RequestParam(value = "collectionIds", defaultValue = "") List<Long> collectionIds) {
        return musicSearchService.getRatings(trackIds, collectionIds);
    }

    @GetMapping("/youtube-video")
    public ResponseEntity<YoutubeVideoResponse> getYoutubeVideoId(@RequestParam("term") String term,
            HttpServletRequest request) {
        String videoId = youtubeService.searchVideoId(term, clientIpResolver.resolve(request));
        if (videoId == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(new YoutubeVideoResponse(videoId));
    }
}
