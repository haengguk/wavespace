package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.services.PreviewService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Optional;

// 미리듣기가 없는 대상은 오류가 아니라 버튼을 끄는 신호라 204로 응답
@RestController
@RequestMapping("/api/music/previews")
public class PreviewController {

    private final PreviewService previewService;

    public PreviewController(PreviewService previewService) {
        this.previewService = previewService;
    }

    @GetMapping("/songs/{itunesTrackId}")
    public ResponseEntity<PreviewTrackResponseDto> songPreview(@PathVariable("itunesTrackId") Long itunesTrackId) {
        return toResponse(previewService.songPreview(itunesTrackId));
    }

    // 순위처럼 곡이 많은 목록용. 미리듣기가 있는 곡만 요청한 순서대로
    @GetMapping("/songs")
    public List<PreviewTrackResponseDto> songPreviews(@RequestParam("ids") List<Long> itunesTrackIds) {
        return previewService.previewsOf(itunesTrackIds);
    }

    @GetMapping("/albums/{itunesCollectionId}")
    public ResponseEntity<PreviewTrackResponseDto> albumPreview(
            @PathVariable("itunesCollectionId") Long itunesCollectionId) {
        return toResponse(previewService.albumPreview(itunesCollectionId));
    }

    @GetMapping("/artists")
    public ResponseEntity<PreviewTrackResponseDto> artistPreview(
            @RequestParam("name") String name,
            @RequestParam(value = "id", required = false) Long itunesArtistId) {
        if (name.isBlank()) {
            return ResponseEntity.badRequest().build();
        }
        return toResponse(previewService.artistPreview(name, itunesArtistId));
    }

    private static ResponseEntity<PreviewTrackResponseDto> toResponse(Optional<PreviewTrackResponseDto> preview) {
        return preview.map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }
}
