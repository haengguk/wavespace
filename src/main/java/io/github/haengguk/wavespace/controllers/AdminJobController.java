package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.AdminJobListResponseDto;
import io.github.haengguk.wavespace.dto.AdminJobRunDto;
import io.github.haengguk.wavespace.dto.AdminJobRunListResponseDto;
import io.github.haengguk.wavespace.dto.AdminJobRunStartResponseDto;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.AdminJobService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/jobs")
public class AdminJobController {

    private final AdminJobService adminJobService;

    public AdminJobController(AdminJobService adminJobService) {
        this.adminJobService = adminJobService;
    }

    @GetMapping
    public ResponseEntity<AdminJobListResponseDto> list(@AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminJobService.list(authUser.id()));
    }

    @GetMapping("/{job}/runs")
    public ResponseEntity<AdminJobRunListResponseDto> runs(
            @PathVariable Job job,
            @RequestParam(defaultValue = "10") int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminJobService.runs(authUser.id(), job, size));
    }

    @GetMapping("/runs/{runId}")
    public ResponseEntity<AdminJobRunDto> run(
            @PathVariable Long runId,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(adminJobService.run(authUser.id(), runId));
    }

    // 실행은 별도 스레드에서. 진행은 /runs/{runId}로 확인
    @PostMapping("/{job}/runs")
    public ResponseEntity<AdminJobRunStartResponseDto> start(
            @PathVariable Job job,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(adminJobService.start(authUser.id(), job));
    }
}
