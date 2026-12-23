package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.FeedPageResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.FeedService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
public class FeedController {

    private static final String DEFAULT_SIZE = "" + FeedService.DEFAULT_PAGE_SIZE;

    private final FeedService feedService;

    public FeedController(FeedService feedService) {
        this.feedService = feedService;
    }

    @GetMapping("/api/feed")
    public ResponseEntity<FeedPageResponseDto> getFeed(
            @RequestParam(value = "cursor", required = false) Long cursor,
            @RequestParam(value = "size", defaultValue = DEFAULT_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(feedService.getFeed(authUser.id(), cursor, size));
    }

    @GetMapping("/api/feed/all")
    public ResponseEntity<FeedPageResponseDto> getAllFeed(
            @RequestParam(value = "cursor", required = false) Long cursor,
            @RequestParam(value = "size", defaultValue = DEFAULT_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(feedService.getAllFeed(authUser.id(), cursor, size));
    }

    // 타임라인에서 한 줄로 묶인 평가를 펼칠 때 사용
    @GetMapping("/api/feed/ratings")
    public ResponseEntity<FeedPageResponseDto> getRatings(
            @RequestParam("actorId") Long actorId,
            @RequestParam("date") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(value = "cursor", required = false) Long cursor,
            @RequestParam(value = "size", defaultValue = DEFAULT_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(feedService.getRatings(actorId, date, authUser.id(), cursor, size));
    }

    @GetMapping("/api/users/{userId}/activities")
    public ResponseEntity<FeedPageResponseDto> getUserActivities(
            @PathVariable("userId") Long userId,
            @RequestParam(value = "cursor", required = false) Long cursor,
            @RequestParam(value = "size", defaultValue = DEFAULT_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(feedService.getUserActivities(userId, authUser == null ? null : authUser.id(),
                cursor, size));
    }
}
