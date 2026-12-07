package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ArtistStatusResponseDto;
import io.github.haengguk.wavespace.dto.ListenLaterItemResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.ListenLaterService;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Locale;

@RestController
public class ListenLaterController {

    private static final String DEFAULT_PAGE_SIZE = "24";

    private final ListenLaterService listenLaterService;

    public ListenLaterController(ListenLaterService listenLaterService) {
        this.listenLaterService = listenLaterService;
    }

    @PutMapping("/api/users/me/listen-later/{type}/{itunesId}")
    public ResponseEntity<Void> add(
            @PathVariable("type") String type,
            @PathVariable("itunesId") Long itunesId,
            @AuthenticationPrincipal AuthUser authUser) {
        listenLaterService.add(authUser.id(), parseType(type), itunesId);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/api/users/me/listen-later/{type}/{itunesId}")
    public ResponseEntity<Void> remove(
            @PathVariable("type") String type,
            @PathVariable("itunesId") Long itunesId,
            @AuthenticationPrincipal AuthUser authUser) {
        listenLaterService.remove(authUser.id(), parseType(type), itunesId);
        return ResponseEntity.noContent().build();
    }

    // /api/artists/** GET은 공개 경로라 로그인 사용자 전용 상태는 /api/users/me 아래에 둠
    @GetMapping("/api/users/me/artists/{itunesArtistId}/status")
    public ResponseEntity<ArtistStatusResponseDto> getArtistStatus(
            @PathVariable("itunesArtistId") Long itunesArtistId,
            @AuthenticationPrincipal AuthUser authUser) {
        return ResponseEntity.ok(listenLaterService.getArtistStatus(authUser.id(), itunesArtistId));
    }

    @GetMapping("/api/users/{userId}/listen-later")
    public ResponseEntity<Page<ListenLaterItemResponseDto>> getListenLater(
            @PathVariable("userId") Long userId,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = DEFAULT_PAGE_SIZE) int size) {
        return ResponseEntity.ok(listenLaterService.getListenLater(userId, page, size));
    }

    // 경로의 종류는 소문자 song | album | artist
    private ReviewTargetType parseType(String type) {
        try {
            return ReviewTargetType.valueOf(type.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "종류는 song, album, artist 중 하나여야 합니다.");
        }
    }
}
