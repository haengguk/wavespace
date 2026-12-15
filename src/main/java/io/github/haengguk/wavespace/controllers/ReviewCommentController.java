package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ReviewCommentRequestDto;
import io.github.haengguk.wavespace.dto.ReviewCommentResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.ReviewCommentService;
import io.github.haengguk.wavespace.validation.SortWhitelist;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reviews/{reviewId}/comments")
public class ReviewCommentController {

    // 오래된 순. 같은 시각 댓글의 페이지 경계가 흔들리지 않도록 id를 보조 정렬로 사용
    private static final SortWhitelist SORTS = SortWhitelist.of(
            Sort.by(Sort.Direction.ASC, "createdAt", "id"), "id", "createdAt");

    private final ReviewCommentService reviewCommentService;

    public ReviewCommentController(ReviewCommentService reviewCommentService) {
        this.reviewCommentService = reviewCommentService;
    }

    @GetMapping
    public ResponseEntity<Page<ReviewCommentResponseDto>> getComments(
            @PathVariable("reviewId") Long reviewId,
            @PageableDefault(size = 20) Pageable pageable) {
        return ResponseEntity.ok(reviewCommentService.getComments(reviewId, SORTS.apply(pageable)));
    }

    @PostMapping
    public ResponseEntity<ReviewCommentResponseDto> addComment(
            @PathVariable("reviewId") Long reviewId,
            @Valid @RequestBody ReviewCommentRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(reviewCommentService.addComment(reviewId, request, authUser.id()));
    }

    @PutMapping("/{commentId}")
    public ResponseEntity<ReviewCommentResponseDto> updateComment(
            @PathVariable("reviewId") Long reviewId,
            @PathVariable("commentId") Long commentId,
            @Valid @RequestBody ReviewCommentRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(reviewCommentService.updateComment(reviewId, commentId, request, authUser.id()));
    }

    @DeleteMapping("/{commentId}")
    public ResponseEntity<Void> deleteComment(
            @PathVariable("reviewId") Long reviewId,
            @PathVariable("commentId") Long commentId,
            @AuthenticationPrincipal AuthUser authUser) {
        reviewCommentService.deleteComment(reviewId, commentId, authUser.id());
        return ResponseEntity.noContent().build();
    }
}
