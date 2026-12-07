package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.FollowSuggestionResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.FollowService;
import io.github.haengguk.wavespace.services.FollowSuggestionService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class FollowSuggestionController {

    private static final String DEFAULT_SIZE = "" + FollowService.DEFAULT_PAGE_SIZE;

    private final FollowSuggestionService followSuggestionService;

    public FollowSuggestionController(FollowSuggestionService followSuggestionService) {
        this.followSuggestionService = followSuggestionService;
    }

    @GetMapping("/api/users/me/follow-suggestions")
    public ResponseEntity<List<FollowSuggestionResponseDto>> getFollowSuggestions(
            @RequestParam(value = "size", defaultValue = DEFAULT_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(followSuggestionService.getSuggestions(authUser.id(), size));
    }
}
