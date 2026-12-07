package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.AdminAuditPageResponseDto;
import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.AdminAuditService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/audit-logs")
public class AdminAuditController {

    private final AdminAuditService adminAuditService;

    public AdminAuditController(AdminAuditService adminAuditService) {
        this.adminAuditService = adminAuditService;
    }

    @GetMapping
    public ResponseEntity<AdminAuditPageResponseDto> list(
            @RequestParam(required = false) AdminAuditAction action,
            @RequestParam(required = false) Long adminId,
            @RequestParam(required = false) Long subject,
            @RequestParam(required = false) Long before,
            @RequestParam(defaultValue = "30") int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminAuditService.page(authUser.id(), action, adminId, subject, before, size));
    }
}
