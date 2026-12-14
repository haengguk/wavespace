package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.AdminArtistCoverageResponseDto;
import io.github.haengguk.wavespace.dto.AdminArtistDetailResponseDto;
import io.github.haengguk.wavespace.dto.AdminArtistFocusRequestDto;
import io.github.haengguk.wavespace.dto.AdminArtistMediaRequestDto;
import io.github.haengguk.wavespace.dto.AdminArtistPageResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.AdminArtistService;
import io.github.haengguk.wavespace.services.AdminArtistService.MediaKind;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

// 아티스트 사진·배경 수동 지정. 변경 요청은 바뀐 상세를 그대로 돌려줌
@RestController
@RequestMapping("/api/admin/artists")
public class AdminArtistController {

    private final AdminArtistService adminArtistService;

    public AdminArtistController(AdminArtistService adminArtistService) {
        this.adminArtistService = adminArtistService;
    }

    @GetMapping
    public ResponseEntity<AdminArtistPageResponseDto> list(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminArtistService.list(authUser.id(), q, page, size));
    }

    @GetMapping("/coverage")
    public ResponseEntity<AdminArtistCoverageResponseDto> coverage(@AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminArtistService.coverage(authUser.id()));
    }

    @GetMapping("/{artistId}")
    public ResponseEntity<AdminArtistDetailResponseDto> detail(
            @PathVariable Long artistId, @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminArtistService.detail(authUser.id(), artistId));
    }

    @PutMapping("/{artistId}/photo")
    public ResponseEntity<AdminArtistDetailResponseDto> assignPhoto(
            @PathVariable Long artistId,
            @Valid @RequestBody AdminArtistMediaRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminArtistService.assignPhoto(authUser.id(), artistId, request.fileName()));
    }

    @DeleteMapping("/{artistId}/photo")
    public ResponseEntity<AdminArtistDetailResponseDto> releasePhoto(
            @PathVariable Long artistId, @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminArtistService.release(authUser.id(), artistId, MediaKind.PHOTO));
    }

    @PutMapping("/{artistId}/banner")
    public ResponseEntity<AdminArtistDetailResponseDto> assignBanner(
            @PathVariable Long artistId,
            @Valid @RequestBody AdminArtistMediaRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminArtistService.assignBanner(authUser.id(), artistId, request.fileName(),
                request.focusY()));
    }

    @PatchMapping("/{artistId}/banner/focus")
    public ResponseEntity<AdminArtistDetailResponseDto> changeBannerFocus(
            @PathVariable Long artistId,
            @Valid @RequestBody AdminArtistFocusRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminArtistService.changeBannerFocus(authUser.id(), artistId, request.focusY()));
    }

    @DeleteMapping("/{artistId}/banner")
    public ResponseEntity<AdminArtistDetailResponseDto> releaseBanner(
            @PathVariable Long artistId, @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminArtistService.release(authUser.id(), artistId, MediaKind.BANNER));
    }
}
