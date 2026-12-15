package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ConcertDetailResponseDto;
import io.github.haengguk.wavespace.dto.ConcertPageResponseDto;
import io.github.haengguk.wavespace.dto.ConcertSummaryResponseDto;
import io.github.haengguk.wavespace.models.ConcertStatus;
import io.github.haengguk.wavespace.services.concert.ArtistConcertService;
import io.github.haengguk.wavespace.services.concert.ConcertQueryService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api")
public class ConcertController {

    private final ConcertQueryService concertQueryService;
    private final ArtistConcertService artistConcertService;

    public ConcertController(ConcertQueryService concertQueryService, ArtistConcertService artistConcertService) {
        this.concertQueryService = concertQueryService;
        this.artistConcertService = artistConcertService;
    }

    @GetMapping("/concerts")
    public ResponseEntity<ConcertPageResponseDto> getConcerts(
            @RequestParam(name = "status", defaultValue = "UPCOMING") ConcertStatus status,
            @RequestParam(name = "area", required = false) String area,
            @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate from,
            @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(name = "q", required = false) String query,
            @RequestParam(name = "foreignTour", defaultValue = "false") boolean foreignTour,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "20") int size) {
        return ResponseEntity.ok(concertQueryService.getConcerts(status, area, from, to, query, foreignTour, page,
                size));
    }

    @GetMapping("/concerts/{kopisId}")
    public ResponseEntity<ConcertDetailResponseDto> getConcert(@PathVariable("kopisId") String kopisId) {
        return ResponseEntity.ok(concertQueryService.getConcert(kopisId));
    }

    @GetMapping("/artists/{artistName}/concerts")
    public ResponseEntity<List<ConcertSummaryResponseDto>> getArtistConcerts(
            @PathVariable("artistName") String artistName,
            @RequestParam(name = "artistId", required = false) Long artistId,
            @RequestParam(name = "status", required = false) ConcertStatus status) {
        return ResponseEntity.ok(artistConcertService.getArtistConcerts(artistName, artistId, status));
    }
}
