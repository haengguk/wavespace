package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.AvatarResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.AvatarService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

@RestController
@RequestMapping("/api/users/me/avatar")
public class UserAvatarController {

    private final AvatarService avatarService;

    public UserAvatarController(AvatarService avatarService) {
        this.avatarService = avatarService;
    }

    @PutMapping
    public ResponseEntity<AvatarResponseDto> upload(
            @AuthenticationPrincipal AuthUser authUser,
            @RequestPart("file") MultipartFile file) {
        return ResponseEntity.ok(new AvatarResponseDto(avatarService.upload(authUser.id(), readBytes(file))));
    }

    @DeleteMapping
    public ResponseEntity<Void> remove(@AuthenticationPrincipal AuthUser authUser) {
        avatarService.remove(authUser.id());
        return ResponseEntity.noContent().build();
    }

    private static byte[] readBytes(MultipartFile file) {
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "사진을 읽을 수 없습니다. 다시 시도해 주세요.");
        }
    }
}
