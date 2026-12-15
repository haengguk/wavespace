package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.PostCommentLikeResponseDto;
import io.github.haengguk.wavespace.dto.PostCommentRequestDto;
import io.github.haengguk.wavespace.services.PostCommentService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import io.github.haengguk.wavespace.dto.PostCommentResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.validation.SortWhitelist;

@RestController
@RequestMapping("/api/board/{postId}/comments")
public class PostCommentController {

    private static final SortWhitelist SORTS = SortWhitelist.of(
            Sort.by(Sort.Direction.ASC, "createdAt"), "id", "createdAt", "likeCount");

    private final PostCommentService postCommentService;

    public PostCommentController(PostCommentService postCommentService) {
        this.postCommentService = postCommentService;
    }

    @PostMapping
    public ResponseEntity<PostCommentResponseDto> addComment(
            @PathVariable("postId") Long postId,
            @Valid @RequestBody PostCommentRequestDto postCommentRequestDto,
            @AuthenticationPrincipal AuthUser authUser) {
        PostCommentResponseDto postComment = postCommentService.addComment(postId, postCommentRequestDto, authUser.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(postComment);
    }

    @PostMapping("/{commentId}/like")
    public ResponseEntity<PostCommentLikeResponseDto> likeComment(
            @PathVariable("postId") Long postId,
            @PathVariable("commentId") Long commentId,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(postCommentService.toggleCommentLike(commentId, authUser.id()));
    }

    @GetMapping
    public ResponseEntity<Page<PostCommentResponseDto>> getPagedPostComments(
            @PathVariable("postId") Long postId,
            @PageableDefault(size = 10) Pageable pageable,
            @AuthenticationPrincipal AuthUser authUser) {
        Long viewerId = authUser == null ? null : authUser.id();
        Page<PostCommentResponseDto> page = postCommentService.getCommentsByPostId(postId, SORTS.apply(pageable), viewerId);
        return ResponseEntity.ok(page);
    }

    @PutMapping("/{commentId}")
    public ResponseEntity<PostCommentResponseDto> updateComment(
            @PathVariable("postId") Long postId,
            @PathVariable("commentId") Long commentId,
            @Valid @RequestBody PostCommentRequestDto postCommentRequestDto,
            @AuthenticationPrincipal AuthUser authUser) {

        PostCommentResponseDto updatedComment = postCommentService
                .updateComment(postId, commentId, postCommentRequestDto, authUser.id());
        return ResponseEntity.ok(updatedComment);
    }

    @DeleteMapping("/{commentId}")
    public ResponseEntity<Void> deleteComment(
            @PathVariable("postId") Long postId,
            @PathVariable("commentId") Long commentId,
            @AuthenticationPrincipal AuthUser authUser) {

        postCommentService.deleteComment(postId, commentId, authUser.id());
        return ResponseEntity.noContent().build();
    }

}
