package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.NotificationPageResponseDto;
import io.github.haengguk.wavespace.dto.UnreadCountResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.NotificationInboxService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private static final String DEFAULT_SIZE = "" + NotificationInboxService.DEFAULT_PAGE_SIZE;

    private final NotificationInboxService notificationInboxService;

    public NotificationController(NotificationInboxService notificationInboxService) {
        this.notificationInboxService = notificationInboxService;
    }

    @GetMapping
    public ResponseEntity<NotificationPageResponseDto> getNotifications(
            @RequestParam(value = "cursor", required = false) Long cursor,
            @RequestParam(value = "size", defaultValue = DEFAULT_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(notificationInboxService.getNotifications(authUser.id(), cursor, size));
    }

    @GetMapping("/unread-count")
    public ResponseEntity<UnreadCountResponseDto> countUnread(@AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(notificationInboxService.countUnread(authUser.id()));
    }

    @PostMapping("/read-all")
    public ResponseEntity<Void> markAllRead(@AuthenticationPrincipal AuthUser authUser) {
        notificationInboxService.markAllRead(authUser.id());
        return ResponseEntity.noContent().build();
    }
}
