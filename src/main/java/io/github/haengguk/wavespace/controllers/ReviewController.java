package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ReviewDetailResponseDto;
import io.github.haengguk.wavespace.dto.ReviewPageResponseDto;
import io.github.haengguk.wavespace.dto.ReviewRequestDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.ReviewUpdateRequestDto;
import io.github.haengguk.wavespace.services.ReviewService;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.validation.SortWhitelist;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;

@RestController
@RequestMapping("/api/reviews")
public class ReviewController {

    private static final SortWhitelist SORTS = SortWhitelist.of(
            Sort.by(Sort.Direction.DESC, "createdAt", "id"), "id", "createdAt", "likeCount", "commentCount", "ratingHalf");

    private static final String SONG_REVIEW_PAGE_SIZE = "" + ReviewService.SONG_REVIEW_PAGE_SIZE;

    private final ReviewService reviewService;

    public ReviewController(ReviewService reviewService) {
        this.reviewService = reviewService;
    }

    @PostMapping
    public ResponseEntity<ReviewResponseDto> addReview(
            @Valid @RequestBody ReviewRequestDto reviewRequestDto,
            @AuthenticationPrincipal AuthUser authUser) {

        ReviewResponseDto savedReview = reviewService.addReview(reviewRequestDto, authUser.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(savedReview);
    }

    @GetMapping("/{id}")
    public ResponseEntity<ReviewDetailResponseDto> getReview(
            @PathVariable("id") Long id,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(reviewService.getReviewDetail(id, viewerId(authUser)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ReviewResponseDto> updateReview(
            @PathVariable("id") Long id,
            @Valid @RequestBody ReviewUpdateRequestDto reviewRequestDto,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(reviewService.updateReview(id, reviewRequestDto, authUser.id()));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteReview(
            @PathVariable("id") Long id,
            @AuthenticationPrincipal AuthUser authUser) {
        reviewService.deleteReview(id, authUser.id());
        return ResponseEntity.noContent().build();
    }

    @GetMapping(params = "songId")
    public ResponseEntity<ReviewPageResponseDto> getReviewsBySong(
            @RequestParam("songId") Long songId,
            @RequestParam(value = "sort", required = false, defaultValue = "latest") String sort,
            @RequestParam(value = "rating", required = false) BigDecimal rating,
            @RequestParam(value = "hasText", defaultValue = "false") boolean hasText,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = SONG_REVIEW_PAGE_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(reviewService.getReviewBySong(songId, sort, rating, hasText, page, size,
                viewerId(authUser)));
    }

    // 둘러보기 조건이 하나도 없으면 기존 호출(홈·랜딩의 sort=likeCount,desc 등) 그대로. 조건이 있으면 sort는 무시
    @GetMapping
    public ResponseEntity<Page<ReviewResponseDto>> getReviews(
            @RequestParam(value = "order", required = false) String order,
            @RequestParam(value = "type", required = false) String type,
            @RequestParam(value = "genre", required = false) String genre,
            @RequestParam(value = "year", required = false) Integer year,
            @RequestParam(value = "decade", required = false) Integer decade,
            @PageableDefault(size = 10) Pageable pageable,
            @AuthenticationPrincipal AuthUser authUser) {
        if (order == null && type == null && genre == null && year == null && decade == null) {
            return ResponseEntity.ok(reviewService.getAllReviews(SORTS.apply(pageable), viewerId(authUser)));
        }
        return ResponseEntity.ok(reviewService.browseReviews(order, type, genre, year, decade,
                pageable.getPageNumber(), pageable.getPageSize(), viewerId(authUser)));
    }

    @PostMapping("/{id}/like")
    public ResponseEntity<Void> likeReview(
            @PathVariable("id") Long id,
            @AuthenticationPrincipal AuthUser authUser) {
        reviewService.toggleReviewLike(id, authUser.id());
        return ResponseEntity.ok().build();
    }

    private Long viewerId(AuthUser authUser) {
        return authUser == null ? null : authUser.id();
    }
}
