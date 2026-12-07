package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.DiaryEntryResponseDto;
import io.github.haengguk.wavespace.dto.ListenCreateResponseDto;
import io.github.haengguk.wavespace.dto.ListenRequestDto;
import io.github.haengguk.wavespace.dto.ListenResponseDto;
import io.github.haengguk.wavespace.dto.ListenUpdateRequestDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.ListenService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ListenController {

    private static final String DEFAULT_PAGE_SIZE = "30";

    private final ListenService listenService;

    public ListenController(ListenService listenService) {
        this.listenService = listenService;
    }

    @PostMapping("/api/listens")
    public ResponseEntity<ListenCreateResponseDto> create(
            @Valid @RequestBody ListenRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(listenService.create(authUser.id(), request));
    }

    @PutMapping("/api/listens/{id}")
    public ResponseEntity<ListenResponseDto> update(
            @PathVariable("id") Long id,
            @Valid @RequestBody ListenUpdateRequestDto request,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(listenService.update(id, authUser.id(), request));
    }

    @DeleteMapping("/api/listens/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable("id") Long id,
            @AuthenticationPrincipal AuthUser authUser) {
        listenService.delete(id, authUser.id());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/api/users/{userId}/listens")
    public ResponseEntity<Page<DiaryEntryResponseDto>> getDiary(
            @PathVariable("userId") Long userId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = DEFAULT_PAGE_SIZE) int size) {
        return ResponseEntity.ok(listenService.getDiary(userId, page, size));
    }
}
