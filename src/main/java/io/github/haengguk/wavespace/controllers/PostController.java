package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.PostNoticeResponseDto;
import io.github.haengguk.wavespace.dto.PostRequestDto;
import io.github.haengguk.wavespace.dto.PostResponseDto;
import io.github.haengguk.wavespace.dto.RecommendedSongResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.PostService;
import io.github.haengguk.wavespace.validation.SortWhitelist;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.data.domain.Pageable;

import java.util.List;

@RestController
@RequestMapping("/api/board")
public class PostController {

    private static final SortWhitelist SORTS = SortWhitelist.of(
            Sort.by(Sort.Direction.DESC, "createdAt"), "id", "createdAt", "likeCount", "commentCount");

    private static final int MAX_POPULAR_SONGS = 10;

    private final PostService postService;

    public PostController(PostService postService) {
        this.postService = postService;
    }

    @PostMapping
    public ResponseEntity<PostResponseDto> addPost(@Valid @RequestBody PostRequestDto postRequestDto,
            @AuthenticationPrincipal AuthUser authUser) {
        PostResponseDto newPost = postService.addPost(postRequestDto, authUser.id());
        return ResponseEntity.status(HttpStatus.CREATED).body(newPost);
    }

    @GetMapping
    public Page<PostResponseDto> getPagedPosts(
            @PageableDefault(size = 10) Pageable pageable,
            @RequestParam(defaultValue = "false") boolean excludeNotices,
            @AuthenticationPrincipal AuthUser authUser) {

        return postService.getAllPosts(SORTS.apply(pageable), excludeNotices, viewerId(authUser));
    }

    @GetMapping("/notices")
    public List<PostNoticeResponseDto> getNotices() {
        return postService.getNotices();
    }

    @GetMapping("/popular-songs")
    public List<RecommendedSongResponseDto> getMostMentionedSongs(
            @RequestParam(defaultValue = "5") int size) {
        return postService.getMostMentionedSongs(Math.max(1, Math.min(size, MAX_POPULAR_SONGS)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<PostResponseDto> getPostById(
            @PathVariable("id") Long id,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(postService.getPostResponseDtoById(id, viewerId(authUser)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deletePostById(
            @PathVariable("id") Long id,
            @AuthenticationPrincipal AuthUser authUser) {
        postService.deletePostById(id, authUser.id());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}")
    public ResponseEntity<PostResponseDto> updatePostById(
            @PathVariable("id") Long id,
            @Valid @RequestBody PostRequestDto postRequestDto,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(postService.updatePostById(id, postRequestDto, authUser.id()));
    }

    @PostMapping("/{id}/like")
    public ResponseEntity<Void> likePost(
            @PathVariable("id") Long id,
            @AuthenticationPrincipal AuthUser authUser) {
        postService.togglePostLike(id, authUser.id());
        return ResponseEntity.ok().build();
    }

    private Long viewerId(AuthUser authUser) {
        return authUser == null ? null : authUser.id();
    }
}
