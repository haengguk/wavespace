package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.FollowUserResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.FollowService;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users/{userId}")
public class FollowController {

    private final FollowService followService;

    public FollowController(FollowService followService) {
        this.followService = followService;
    }

    @PutMapping("/follow")
    public ResponseEntity<Void> follow(
            @PathVariable("userId") Long userId,
            @AuthenticationPrincipal AuthUser authUser) {
        followService.follow(authUser.id(), userId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/follow")
    public ResponseEntity<Void> unfollow(
            @PathVariable("userId") Long userId,
            @AuthenticationPrincipal AuthUser authUser) {
        followService.unfollow(authUser.id(), userId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/followers")
    public ResponseEntity<Page<FollowUserResponseDto>> getFollowers(
            @PathVariable("userId") Long userId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "" + FollowService.DEFAULT_PAGE_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(followService.getFollowers(userId, page, size, viewerId(authUser)));
    }

    @GetMapping("/following")
    public ResponseEntity<Page<FollowUserResponseDto>> getFollowing(
            @PathVariable("userId") Long userId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "" + FollowService.DEFAULT_PAGE_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(followService.getFollowing(userId, page, size, viewerId(authUser)));
    }

    private Long viewerId(AuthUser authUser) {
        return authUser == null ? null : authUser.id();
    }
}
