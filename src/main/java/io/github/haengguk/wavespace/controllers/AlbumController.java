package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.AlbumRatingSummaryResponseDto;
import io.github.haengguk.wavespace.dto.AlbumResponseDto;
import io.github.haengguk.wavespace.dto.AlbumReviewRequestDto;
import io.github.haengguk.wavespace.dto.AlbumStatusResponseDto;
import io.github.haengguk.wavespace.dto.NewReleasePageResponseDto;
import io.github.haengguk.wavespace.dto.PopularAlbumResponseDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.AlbumService;
import io.github.haengguk.wavespace.services.NewReleaseService;
import io.github.haengguk.wavespace.services.ReviewService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/albums")
public class AlbumController {

    private static final String NEW_RELEASE_PAGE_SIZE = "" + NewReleaseService.DEFAULT_PAGE_SIZE;

    private final AlbumService albumService;
    private final ReviewService reviewService;
    private final NewReleaseService newReleaseService;

    public AlbumController(AlbumService albumService, ReviewService reviewService,
            NewReleaseService newReleaseService) {
        this.albumService = albumService;
        this.reviewService = reviewService;
        this.newReleaseService = newReleaseService;
    }

    @GetMapping("/popular")
    public List<PopularAlbumResponseDto> getPopularAlbums(
            @RequestParam(value = "country", defaultValue = "KR") String country,
            @RequestParam(value = "limit", defaultValue = "12") int limit) {
        return albumService.getPopular(country, limit);
    }

    @GetMapping("/new-releases")
    public NewReleasePageResponseDto getNewReleases(
            @RequestParam(value = "sort", required = false) String sort,
            @RequestParam(value = "type", required = false) String type,
            @RequestParam(value = "genre", required = false) String genre,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = NEW_RELEASE_PAGE_SIZE) int size) {
        return newReleaseService.getNewReleases(sort, type, genre, page, size);
    }

    @GetMapping("/{itunesCollectionId}")
    public AlbumResponseDto getAlbum(@PathVariable("itunesCollectionId") Long itunesCollectionId) {
        return albumService.getAlbum(itunesCollectionId);
    }

    @GetMapping("/{itunesCollectionId}/ratings")
    public AlbumRatingSummaryResponseDto getRatingSummary(@PathVariable("itunesCollectionId") Long itunesCollectionId) {
        return albumService.getRatingSummary(itunesCollectionId);
    }

    @GetMapping("/{itunesCollectionId}/reviews")
    public Page<ReviewResponseDto> getReviews(
            @PathVariable("itunesCollectionId") Long itunesCollectionId,
            @RequestParam(value = "sort", defaultValue = "createdAt") String sort,
            @RequestParam(value = "rating", required = false) BigDecimal rating,
            @RequestParam(value = "hasText", defaultValue = "false") boolean hasText,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "10") int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return reviewService.getReviewByAlbum(itunesCollectionId, sort, rating, hasText, page, size,
                authUser == null ? null : authUser.id());
    }

    @GetMapping("/{itunesCollectionId}/status")
    public AlbumStatusResponseDto getStatus(
            @PathVariable("itunesCollectionId") Long itunesCollectionId,
            @AuthenticationPrincipal AuthUser authUser) {
        return albumService.getStatus(itunesCollectionId, authUser.id());
    }

    @PostMapping("/{itunesCollectionId}/reviews")
    public ResponseEntity<ReviewResponseDto> addReview(
            @PathVariable("itunesCollectionId") Long itunesCollectionId,
            @Valid @RequestBody AlbumReviewRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        ReviewResponseDto saved = reviewService.addAlbumReview(itunesCollectionId, request, authUser.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }
}
