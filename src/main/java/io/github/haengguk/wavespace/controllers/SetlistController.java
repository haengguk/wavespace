package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ArtistSetlistsResponseDto;
import io.github.haengguk.wavespace.dto.ConcertSetlistsResponseDto;
import io.github.haengguk.wavespace.dto.SetlistDetailResponseDto;
import io.github.haengguk.wavespace.security.ClientIpResolver;
import io.github.haengguk.wavespace.services.setlist.SetlistService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class SetlistController {

    private final SetlistService setlistService;
    private final ClientIpResolver clientIpResolver;

    public SetlistController(SetlistService setlistService, ClientIpResolver clientIpResolver) {
        this.setlistService = setlistService;
        this.clientIpResolver = clientIpResolver;
    }

    @GetMapping("/artists/{artistName}/setlists")
    public ResponseEntity<ArtistSetlistsResponseDto> getArtistSetlists(
            @PathVariable("artistName") String artistName,
            @RequestParam(name = "artistId", required = false) Long artistId,
            @RequestParam(name = "page", defaultValue = "1") int page,
            HttpServletRequest request) {
        return ResponseEntity.ok(setlistService.getArtistSetlists(artistName, artistId, page,
                clientIpResolver.resolve(request)));
    }

    @GetMapping("/concerts/{kopisId}/setlists")
    public ResponseEntity<ConcertSetlistsResponseDto> getConcertSetlists(
            @PathVariable("kopisId") String kopisId,
            HttpServletRequest request) {
        return ResponseEntity.ok(setlistService.getConcertSetlists(kopisId, clientIpResolver.resolve(request)));
    }

    @GetMapping("/setlists/{setlistId}")
    public ResponseEntity<SetlistDetailResponseDto> getSetlist(
            @PathVariable("setlistId") String setlistId,
            HttpServletRequest request) {
        return ResponseEntity.ok(setlistService.getSetlist(setlistId, clientIpResolver.resolve(request)));
    }
}
