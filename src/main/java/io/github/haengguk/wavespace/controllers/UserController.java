package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.BoardResponseDto;
import io.github.haengguk.wavespace.dto.MyRatingStatsResponseDto;
import io.github.haengguk.wavespace.dto.PreferredGenresRequestDto;
import io.github.haengguk.wavespace.dto.PreferredGenresResponseDto;
import io.github.haengguk.wavespace.dto.PublicUserResponseDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.UserResponseDto;
import io.github.haengguk.wavespace.dto.UserUpdateRequestDto;
import io.github.haengguk.wavespace.dto.UsernameChangeRequestDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.dto.TasteMatchResponseDto;
import io.github.haengguk.wavespace.dto.WithdrawRequestDto;
import io.github.haengguk.wavespace.models.ReviewSubjectType;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.TasteMatchService;
import io.github.haengguk.wavespace.services.UserService;
import io.github.haengguk.wavespace.services.WithdrawalService;
import io.github.haengguk.wavespace.validation.SortWhitelist;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private static final SortWhitelist POST_SORTS = SortWhitelist.of(
            Sort.by(Sort.Direction.DESC, "createdAt"), "id", "createdAt", "likeCount", "commentCount");

    private final UserService userService;
    private final WithdrawalService withdrawalService;
    private final TasteMatchService tasteMatchService;

    public UserController(UserService userService, WithdrawalService withdrawalService,
            TasteMatchService tasteMatchService) {
        this.userService = userService;
        this.withdrawalService = withdrawalService;
        this.tasteMatchService = tasteMatchService;
    }

    @GetMapping("/me")
    public ResponseEntity<UserResponseDto> getMyInfo(@AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(userService.getMyInfo(authUser.id()));
    }

    @PutMapping("/me")
    public ResponseEntity<UserResponseDto> updateMyInfo(
            @AuthenticationPrincipal AuthUser authUser,
            @Valid @RequestBody UserUpdateRequestDto requestDto) {
        return ResponseEntity.ok(userService.updateUserInfo(authUser.id(), requestDto));
    }

    @PutMapping("/me/username")
    public ResponseEntity<UserResponseDto> changeUsername(
            @AuthenticationPrincipal AuthUser authUser,
            @Valid @RequestBody UsernameChangeRequestDto requestDto) {
        return ResponseEntity.ok(userService.changeUsername(authUser.id(), requestDto.getUsername()));
    }

    @PutMapping("/me/genres")
    public ResponseEntity<PreferredGenresResponseDto> updatePreferredGenres(
            @AuthenticationPrincipal AuthUser authUser,
            @Valid @RequestBody PreferredGenresRequestDto requestDto) {
        return ResponseEntity.ok(userService.updatePreferredGenres(authUser.id(), requestDto.getGenres()));
    }

    @PostMapping("/me/onboarding/complete")
    public ResponseEntity<Void> completeOnboarding(@AuthenticationPrincipal AuthUser authUser) {
        userService.completeOnboarding(authUser.id());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/me/withdrawal")
    public ResponseEntity<Void> withdraw(
            @AuthenticationPrincipal AuthUser authUser,
            @Valid @RequestBody WithdrawRequestDto requestDto) {
        withdrawalService.withdraw(authUser.id(), requestDto.getCurrentPassword());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{userId}")
    public ResponseEntity<PublicUserResponseDto> getPublicProfile(
            @PathVariable("userId") Long userId,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(userService.getPublicProfile(userId, authUser == null ? null : authUser.id()));
    }

    @GetMapping("/{userId}/reviews")
    public ResponseEntity<Page<ReviewResponseDto>> getPublicReviews(
            @PathVariable("userId") Long userId,
            @RequestParam(name = "type", required = false) ReviewSubjectType type,
            @RequestParam(name = "hasText", defaultValue = "false") boolean hasText,
            @PageableDefault(size = 10) Pageable pageable,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(userService.getPublicReviews(userId, type, hasText, pageable,
                authUser == null ? null : authUser.id()));
    }

    @GetMapping("/{userId}/rating-stats")
    public ResponseEntity<MyRatingStatsResponseDto> getPublicRatingStats(@PathVariable("userId") Long userId) {
        return ResponseEntity.ok(userService.getPublicRatingStats(userId));
    }

    // 보는 사람 기준 값이라 다른 사용자 번호 경로와 달리 로그인 필요
    @GetMapping("/{userId}/taste-match")
    public ResponseEntity<TasteMatchResponseDto> getTasteMatch(
            @PathVariable("userId") Long userId,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(tasteMatchService.getMatch(authUser.id(), userId));
    }

    @GetMapping("/{userId}/posts")
    public ResponseEntity<Page<BoardResponseDto>> getPublicPosts(
            @PathVariable("userId") Long userId,
            @PageableDefault(size = 10) Pageable pageable) {
        return ResponseEntity.ok(userService.getPublicPosts(userId, POST_SORTS.apply(pageable)));
    }

    @GetMapping("/me/reviews")
    public ResponseEntity<List<ReviewResponseDto>> getMyReviews(
            @RequestParam(name = "hasText", defaultValue = "false") boolean hasText,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(userService.getMyReviews(authUser.id(), hasText));
    }

    @GetMapping("/me/rating-stats")
    public ResponseEntity<MyRatingStatsResponseDto> getMyRatingStats(
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(userService.getMyRatingStats(authUser.id()));
    }

    @GetMapping("/me/liked-songs")
    public ResponseEntity<List<SongResponseDto>> getMyLikedSongs(
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(userService.getMyLikedSongs(authUser.id()));
    }

    @GetMapping("/me/posts")
    public ResponseEntity<List<BoardResponseDto>> getMyPosts(
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(userService.getMyPosts(authUser.id()));
    }
}
