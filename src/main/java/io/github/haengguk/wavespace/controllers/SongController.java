package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.GenreCountResponseDto;
import io.github.haengguk.wavespace.dto.RatingSummaryResponseDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.SongPostResponseDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.dto.SongStatusResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.PostService;
import io.github.haengguk.wavespace.services.ReviewService;
import io.github.haengguk.wavespace.services.SongService;
import io.github.haengguk.wavespace.validation.SortWhitelist;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;

import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/songs")
public class SongController {

    private static final SortWhitelist SONG_SORTS = SortWhitelist.of(Sort.by("id"),
            "id", "title", "artist", "releaseYear", "likeCount", "averageRating", "reviewCount");
    private static final SortWhitelist REVIEW_SORTS = SortWhitelist.of(Sort.by(Sort.Direction.DESC, "createdAt"),
            "id", "createdAt", "likeCount", "commentCount", "ratingHalf");

    private static final int MAX_POST_SIZE = 20;
    private static final int MAX_POPULAR_SIZE = 50;

    private final SongService songService;
    private final ReviewService reviewService;
    private final PostService postService;

    public SongController(SongService songService, ReviewService reviewService, PostService postService) {
        this.songService = songService;
        this.reviewService = reviewService;
        this.postService = postService;
    }

    @GetMapping("/{id}")
    public ResponseEntity<SongResponseDto> getSongById(@PathVariable("id") Long id) {
        return ResponseEntity.ok(songService.getSongResponseById(id));
    }

    @GetMapping("/itunes/{itunesTrackId}")
    public ResponseEntity<SongResponseDto> getSongByItunesId(@PathVariable("itunesTrackId") Long itunesTrackId) {
        return songService.getSongResponseByItunesId(itunesTrackId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}/reviews")
    public Page<ReviewResponseDto> getReviewBySongPaged(
            @PathVariable("id") Long songId,
            @PageableDefault(size = 10) Pageable pageable,
            @AuthenticationPrincipal AuthUser authUser) {
        return reviewService.getReviewBySongId(songId, REVIEW_SORTS.apply(pageable), authUser == null ? null : authUser.id());
    }

    @GetMapping("/{id}/posts")
    public List<SongPostResponseDto> getSongPosts(
            @PathVariable("id") Long songId,
            @RequestParam(value = "size", defaultValue = "5") int size) {
        return postService.getPostsBySong(songId, Math.min(Math.max(size, 1), MAX_POST_SIZE));
    }

    @GetMapping("/genres")
    public List<GenreCountResponseDto> getGenres() {
        return songService.getGenreCounts();
    }

    @GetMapping("/popular")
    public Page<SongResponseDto> getPopularSongs(
            @RequestParam(value = "genres", required = false) List<String> genres,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "20") int size,
            @RequestParam(value = "excludeReviewed", defaultValue = "false") boolean excludeReviewed,
            @AuthenticationPrincipal AuthUser authUser) {
        Pageable pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_POPULAR_SIZE));
        // 비로그인은 누가 평가했는지 알 수 없으므로 옵션을 무시한다.
        Long reviewerId = excludeReviewed && authUser != null ? authUser.id() : null;
        return songService.getPopularSongs(genres, pageable, reviewerId);
    }

    @GetMapping("/search")
    public Page<SongResponseDto> searchSongs(
            @RequestParam(required = false) String title,
            @RequestParam(required = false) String artist,
            @RequestParam(required = false) String genre,
            @RequestParam(required = false) String genreCode,
            Pageable pageable) {
        Pageable sorted = SONG_SORTS.apply(pageable);
        if (title != null) {
            return songService.searchByTitle(title, sorted);
        } else if (artist != null) {
            return songService.searchByArtist(artist, sorted);
        } else if (genre != null) {
            return songService.searchByGenre(genre, sorted);
        } else if (genreCode != null) {
            return songService.searchByPreferredGenre(genreCode, sorted);
        }

        return songService.getSongs(sorted, false);
    }

    @GetMapping
    public Page<SongResponseDto> getAllSongs(
            @RequestParam(required = false) Boolean hasReviews,
            @PageableDefault(size = 10) Pageable pageable) {
        return songService.getSongs(SONG_SORTS.apply(pageable), Boolean.TRUE.equals(hasReviews));
    }

    @PostMapping("/{id}/like")
    public ResponseEntity<Void> likeSong(
            @PathVariable("id") Long id,
            @AuthenticationPrincipal AuthUser authUser) {
        songService.toggleSongLike(id, authUser.id());
        return ResponseEntity.ok().build();
    }

    @GetMapping("/{id}/ratings")
    public ResponseEntity<RatingSummaryResponseDto> getRatingSummary(@PathVariable("id") Long id) {
        return ResponseEntity.ok(songService.getRatingSummary(id));
    }

    @GetMapping("/{id}/status")
    public ResponseEntity<SongStatusResponseDto> getSongStatus(
            @PathVariable("id") Long id,
            @AuthenticationPrincipal AuthUser authUser) {
        if (authUser == null) {
            return ResponseEntity.ok(SongStatusResponseDto.anonymous());
        }
        return ResponseEntity.ok(songService.getSongStatus(id, authUser.id()));
    }
}
