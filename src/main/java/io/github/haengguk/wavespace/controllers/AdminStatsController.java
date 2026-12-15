package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.AdminStatsActivityHoursResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsAuditResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsCatalogResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsEngagementResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsReportsResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsRetentionResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.AdminStatsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/stats")
public class AdminStatsController {

    private final AdminStatsService adminStatsService;

    public AdminStatsController(AdminStatsService adminStatsService) {
        this.adminStatsService = adminStatsService;
    }

    @GetMapping("/overview")
    public ResponseEntity<AdminStatsOverviewResponseDto> overview(
            @RequestParam(defaultValue = "30") int range,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminStatsService.overview(authUser.id(), range));
    }

    @GetMapping("/trends")
    public ResponseEntity<AdminStatsTrendsResponseDto> trends(
            @RequestParam(defaultValue = "30") int range,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminStatsService.trends(authUser.id(), range));
    }

    @GetMapping("/engagement")
    public ResponseEntity<AdminStatsEngagementResponseDto> engagement(
            @RequestParam(defaultValue = "30") int range,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminStatsService.engagement(authUser.id(), range));
    }

    @GetMapping("/activity-hours")
    public ResponseEntity<AdminStatsActivityHoursResponseDto> activityHours(
            @RequestParam(defaultValue = "30") int range,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminStatsService.activityHours(authUser.id(), range));
    }

    @GetMapping("/dig")
    public ResponseEntity<AdminStatsDigResponseDto> dig(
            @RequestParam(defaultValue = "30") int range,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminStatsService.dig(authUser.id(), range));
    }

    @GetMapping("/content")
    public ResponseEntity<AdminStatsContentResponseDto> content(
            @RequestParam(defaultValue = "30") int range,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminStatsService.content(authUser.id(), range));
    }

    @GetMapping("/catalog")
    public ResponseEntity<AdminStatsCatalogResponseDto> catalog(
            @RequestParam(defaultValue = "30") int range,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminStatsService.catalog(authUser.id(), range));
    }

    @GetMapping("/audit")
    public ResponseEntity<AdminStatsAuditResponseDto> audit(
            @RequestParam(defaultValue = "30") int range,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminStatsService.audit(authUser.id(), range));
    }

    @GetMapping("/reports")
    public ResponseEntity<AdminStatsReportsResponseDto> reports(
            @RequestParam(defaultValue = "30") int range,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminStatsService.reports(authUser.id(), range));
    }

    @GetMapping("/retention")
    public ResponseEntity<AdminStatsRetentionResponseDto> retention(
            @RequestParam(defaultValue = "8") int weeks,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminStatsService.retention(authUser.id(), weeks));
    }
}
