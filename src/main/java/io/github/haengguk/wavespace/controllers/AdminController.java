package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.AdminContentHideRequestDto;
import io.github.haengguk.wavespace.dto.AdminReportActionRequestDto;
import io.github.haengguk.wavespace.dto.AdminReportActionResponseDto;
import io.github.haengguk.wavespace.dto.AdminReportPageResponseDto;
import io.github.haengguk.wavespace.dto.AdminReportQueue;
import io.github.haengguk.wavespace.dto.AdminSummaryResponseDto;
import io.github.haengguk.wavespace.dto.SuspensionRequestDto;
import io.github.haengguk.wavespace.dto.SuspensionResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.AdminReportService;
import io.github.haengguk.wavespace.services.UserSuspensionService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminReportService adminReportService;
    private final UserSuspensionService userSuspensionService;

    public AdminController(AdminReportService adminReportService, UserSuspensionService userSuspensionService) {
        this.adminReportService = adminReportService;
        this.userSuspensionService = userSuspensionService;
    }

    @GetMapping("/summary")
    public ResponseEntity<AdminSummaryResponseDto> summary(@AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminReportService.summary(authUser.id()));
    }

    @GetMapping("/reports")
    public ResponseEntity<AdminReportPageResponseDto> reports(
            @RequestParam(defaultValue = "RECEIVED") AdminReportQueue status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminReportService.list(authUser.id(), status, page, size));
    }

    @PostMapping("/reports/actions")
    public ResponseEntity<AdminReportActionResponseDto> act(
            @Valid @RequestBody AdminReportActionRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminReportService.act(authUser.id(), request));
    }

    @PostMapping("/content/hide")
    public ResponseEntity<Void> hideContent(
            @Valid @RequestBody AdminContentHideRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        adminReportService.hideContent(authUser.id(), request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/users/{userId}/suspension")
    public ResponseEntity<SuspensionResponseDto> suspend(
            @PathVariable Long userId,
            @Valid @RequestBody SuspensionRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(userSuspensionService.suspend(authUser.id(), userId, request));
    }

    @DeleteMapping("/users/{userId}/suspension")
    public ResponseEntity<Void> liftSuspension(
            @PathVariable Long userId,
            @AuthenticationPrincipal AuthUser authUser) {
        userSuspensionService.lift(authUser.id(), userId);
        return ResponseEntity.noContent().build();
    }
}
