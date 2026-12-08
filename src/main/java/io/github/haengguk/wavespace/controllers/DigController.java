package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.DigSessionResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.DigSessionService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 판단 저장이 로그인 기준이라 세션 조회도 로그인 필요(기존 anyRequest().authenticated())
@RestController
@RequestMapping("/api/dig")
public class DigController {

    private static final String DEFAULT_SIZE = "" + DigSessionService.DEFAULT_SIZE;
    private static final Pattern ARTIST_SEED = Pattern.compile("artist:([1-9][0-9]{0,17})");

    private final DigSessionService digSessionService;

    public DigController(DigSessionService digSessionService) {
        this.digSessionService = digSessionService;
    }

    @GetMapping("/session")
    public ResponseEntity<DigSessionResponseDto> getSession(
            @RequestParam(value = "seed", required = false) String seed,
            @RequestParam(value = "size", defaultValue = DEFAULT_SIZE) int size,
            @AuthenticationPrincipal AuthUser authUser) {
        if (size < 1 || size > DigSessionService.MAX_SIZE) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "size는 1부터 " + DigSessionService.MAX_SIZE + " 사이여야 합니다.");
        }
        if (seed == null) {
            return ResponseEntity.ok(digSessionService.getTasteSession(authUser.id(), size));
        }
        Matcher matcher = ARTIST_SEED.matcher(seed);
        if (!matcher.matches()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "seed는 artist:{아티스트 ID} 형식이어야 합니다.");
        }
        return ResponseEntity.ok(digSessionService.getSeedSession(authUser.id(), Long.valueOf(matcher.group(1)), size));
    }
}
