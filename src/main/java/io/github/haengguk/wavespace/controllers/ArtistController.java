package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ArtistPhotoResponseDto;
import io.github.haengguk.wavespace.dto.ArtistProfileResponseDto;
import io.github.haengguk.wavespace.dto.ArtistRatingSummaryResponseDto;
import io.github.haengguk.wavespace.dto.ArtistReviewRequestDto;
import io.github.haengguk.wavespace.dto.ArtistSearchResponseDto;
import io.github.haengguk.wavespace.dto.ArtistSongsResponseDto;
import io.github.haengguk.wavespace.dto.ArtistStatsResponseDto;
import io.github.haengguk.wavespace.dto.ItunesResponseDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.SimilarArtistsResponseDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.ArtistSearchService;
import io.github.haengguk.wavespace.services.ArtistSimilarService;
import io.github.haengguk.wavespace.services.ArtistSongService;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.services.ReviewService;
import io.github.haengguk.wavespace.services.SongService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/artists")
public class ArtistController {

    private final MusicSearchService musicSearchService;
    private final SongService songService;
    private final ReviewService reviewService;
    private final ArtistSimilarService artistSimilarService;
    private final ArtistSongService artistSongService;
    private final ArtistSearchService artistSearchService;

    public ArtistController(MusicSearchService musicSearchService, SongService songService,
            ReviewService reviewService, ArtistSimilarService artistSimilarService,
            ArtistSongService artistSongService, ArtistSearchService artistSearchService) {
        this.musicSearchService = musicSearchService;
        this.songService = songService;
        this.reviewService = reviewService;
        this.artistSimilarService = artistSimilarService;
        this.artistSongService = artistSongService;
        this.artistSearchService = artistSearchService;
    }

    // 부분 일치가 아니라 이름이 정확히 같은 아티스트만. 없으면 빈 목록
    @GetMapping("/search")
    public List<ArtistSearchResponseDto> searchArtists(@RequestParam(value = "q", required = false) String query) {
        return artistSearchService.findByExactName(query);
    }

    @GetMapping("/photos")
    public List<ArtistPhotoResponseDto> getArtistPhotos(
            @RequestParam(value = "ids", defaultValue = "") List<Long> itunesArtistIds) {
        return musicSearchService.getArtistPhotos(itunesArtistIds);
    }

    @GetMapping("/{artistName}/profile")
    public ResponseEntity<ArtistProfileResponseDto> getArtistProfile(
            @PathVariable("artistName") String artistName,
            @RequestParam(name = "artistId", required = false) Long artistId) {
        return ResponseEntity.ok(musicSearchService.getArtistProfile(artistName, artistId));
    }

    // 이름은 주소 모양만 맞추고 조회는 iTunes 아티스트 ID로만
    @GetMapping("/{artistName}/similar")
    public SimilarArtistsResponseDto getSimilarArtists(
            @PathVariable("artistName") String artistName,
            @RequestParam(name = "artistId", required = false) Long artistId) {
        return artistSimilarService.getSimilarArtists(artistId);
    }

    @GetMapping("/{artistName}/albums")
    public ResponseEntity<List<ItunesResponseDto.ItunesResultDto>> getArtistAlbums(
            @PathVariable("artistName") String artistName,
            @RequestParam(name = "artistId", required = false) Long artistId) {
        List<ItunesResponseDto.ItunesResultDto> albums = musicSearchService.getArtistAlbums(artistName, artistId);
        return ResponseEntity.ok(albums);
    }

    @GetMapping("/{artistName}/top-tracks")
    public ResponseEntity<List<SongResponseDto>> getArtistTopTracks(@PathVariable("artistName") String artistName) {
        return ResponseEntity.ok(songService.getTopTracksByArtist(artistName));
    }

    // 같은 이름의 다른 아티스트와 섞이지 않도록 이름이 아닌 iTunes 아티스트 ID로 조회
    @GetMapping("/{itunesArtistId:\\d+}/songs")
    public ArtistSongsResponseDto getArtistSongs(@PathVariable("itunesArtistId") Long itunesArtistId) {
        return artistSongService.getSongs(itunesArtistId);
    }

    @GetMapping("/{artistName}/stats")
    public ResponseEntity<ArtistStatsResponseDto> getArtistStats(@PathVariable("artistName") String artistName) {
        return ResponseEntity.ok(songService.getArtistStats(artistName));
    }

    // 아티스트 평가는 이름이 아니라 iTunes 아티스트 ID로만 가림. 이름은 등록할 때 iTunes 확인용
    @GetMapping("/{artistName}/ratings")
    public ArtistRatingSummaryResponseDto getRatings(
            @PathVariable("artistName") String artistName,
            @RequestParam("artistId") Long artistId,
            @AuthenticationPrincipal AuthUser authUser) {
        return reviewService.getArtistRatings(artistId, authUser == null ? null : authUser.id());
    }

    @GetMapping("/{artistName}/reviews")
    public Page<ReviewResponseDto> getReviews(
            @PathVariable("artistName") String artistName,
            @RequestParam("artistId") Long artistId,
            @RequestParam(value = "sort", defaultValue = "popular") String sort,
            @RequestParam(value = "rating", required = false) BigDecimal rating,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "10") int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return reviewService.getReviewsByArtist(artistId, sort, rating, page, size,
                authUser == null ? null : authUser.id());
    }

    @PostMapping("/{artistName}/reviews")
    public ResponseEntity<ReviewResponseDto> addReview(
            @PathVariable("artistName") String artistName,
            @RequestParam("artistId") Long artistId,
            @Valid @RequestBody ArtistReviewRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        ReviewResponseDto saved = reviewService.addArtistReview(artistName, artistId, request, authUser.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }
}
