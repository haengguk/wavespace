package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.security.AuthCookies;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.AuthService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users/me/sessions")
public class UserSessionController {

    private final AuthService authService;
    private final AuthCookies authCookies;

    public UserSessionController(AuthService authService, AuthCookies authCookies) {
        this.authService = authService;
        this.authCookies = authCookies;
    }

    // 이미 발급된 액세스 토큰은 만료(최대 15분)까지 유효
    @PostMapping("/revoke-all")
    public ResponseEntity<Void> revokeAll(@AuthenticationPrincipal AuthUser authUser) {
        authService.revokeAllSessions(authUser.id());
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, authCookies.clear().toString())
                .build();
    }
}
