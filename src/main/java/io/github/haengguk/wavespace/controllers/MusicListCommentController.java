package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.MusicListCommentRequestDto;
import io.github.haengguk.wavespace.dto.MusicListCommentResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.MusicListCommentService;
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
@RequestMapping("/api/lists/{listId}/comments")
public class MusicListCommentController {

    private static final SortWhitelist SORTS = SortWhitelist.of(
            Sort.by(Sort.Direction.ASC, "createdAt"), "id", "createdAt");

    private final MusicListCommentService musicListCommentService;

    public MusicListCommentController(MusicListCommentService musicListCommentService) {
        this.musicListCommentService = musicListCommentService;
    }

    @GetMapping
    public ResponseEntity<Page<MusicListCommentResponseDto>> getComments(
            @PathVariable("listId") Long listId,
            @PageableDefault(size = 10) Pageable pageable,
            @AuthenticationPrincipal AuthUser authUser) {
        Long viewerId = authUser == null ? null : authUser.id();
        return ResponseEntity.ok(musicListCommentService.getComments(listId, SORTS.apply(pageable), viewerId));
    }

    @PostMapping
    public ResponseEntity<MusicListCommentResponseDto> addComment(
            @PathVariable("listId") Long listId,
            @Valid @RequestBody MusicListCommentRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(musicListCommentService.addComment(listId, request, authUser.id()));
    }

    @PutMapping("/{commentId}")
    public ResponseEntity<MusicListCommentResponseDto> updateComment(
            @PathVariable("listId") Long listId,
            @PathVariable("commentId") Long commentId,
            @Valid @RequestBody MusicListCommentRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(musicListCommentService.updateComment(listId, commentId, request, authUser.id()));
    }

    @DeleteMapping("/{commentId}")
    public ResponseEntity<Void> deleteComment(
            @PathVariable("listId") Long listId,
            @PathVariable("commentId") Long commentId,
            @AuthenticationPrincipal AuthUser authUser) {
        musicListCommentService.deleteComment(listId, commentId, authUser.id());
        return ResponseEntity.noContent().build();
    }
}
