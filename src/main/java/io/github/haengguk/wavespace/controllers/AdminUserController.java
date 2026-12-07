package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.AdminAvatarRemoveRequestDto;
import io.github.haengguk.wavespace.dto.AdminSessionRevokeRequestDto;
import io.github.haengguk.wavespace.dto.AdminUserDetailResponseDto;
import io.github.haengguk.wavespace.dto.AdminUserFilter;
import io.github.haengguk.wavespace.dto.AdminUserPageResponseDto;
import io.github.haengguk.wavespace.dto.AdminUserSort;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.AdminUserService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

// 정지·해제는 AdminController의 /users/{id}/suspension
@RestController
@RequestMapping("/api/admin/users")
public class AdminUserController {

    private final AdminUserService adminUserService;

    public AdminUserController(AdminUserService adminUserService) {
        this.adminUserService = adminUserService;
    }

    @GetMapping
    public ResponseEntity<AdminUserPageResponseDto> list(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "ALL") AdminUserFilter status,
            @RequestParam(defaultValue = "RECENT") AdminUserSort sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminUserService.list(authUser.id(), q, status, sort, page, size));
    }

    @GetMapping("/{userId}")
    public ResponseEntity<AdminUserDetailResponseDto> detail(
            @PathVariable Long userId,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminUserService.detail(authUser.id(), userId));
    }

    // 본문은 선택
    @PostMapping("/{userId}/sessions/revoke")
    public ResponseEntity<Void> revokeSessions(
            @PathVariable Long userId,
            @Valid @RequestBody(required = false) AdminSessionRevokeRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        adminUserService.revokeSessions(authUser.id(), userId, request == null ? null : request.note());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{userId}/avatar/remove")
    public ResponseEntity<Void> removeAvatar(
            @PathVariable Long userId,
            @Valid @RequestBody AdminAvatarRemoveRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        adminUserService.removeAvatar(authUser.id(), userId, request.reason());
        return ResponseEntity.noContent().build();
    }
}
