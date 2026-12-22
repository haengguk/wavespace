package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.PostService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/posts")
public class AdminPostController {

    private final PostService postService;

    public AdminPostController(PostService postService) {
        this.postService = postService;
    }

    @PutMapping("/{postId}/notice")
    public ResponseEntity<Void> putUpNotice(
            @PathVariable Long postId,
            @AuthenticationPrincipal AuthUser authUser) {
        postService.changeNotice(postId, true, authUser.id());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{postId}/notice")
    public ResponseEntity<Void> takeDownNotice(
            @PathVariable Long postId,
            @AuthenticationPrincipal AuthUser authUser) {
        postService.changeNotice(postId, false, authUser.id());
        return ResponseEntity.noContent().build();
    }
}
