package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.oauth.SocialCookies;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.UserIdentityService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users/me/reauth")
public class UserReauthController {

    private final UserIdentityService userIdentityService;
    private final SocialCookies socialCookies;

    public UserReauthController(UserIdentityService userIdentityService, SocialCookies socialCookies) {
        this.userIdentityService = userIdentityService;
        this.socialCookies = socialCookies;
    }

    // 연결 티켓과 같은 이유로 티켓은 쿠키로만 전달. 시작 주소는 /api/auth/oauth2/authorization/{provider}?intent=reauth
    @PostMapping
    public ResponseEntity<Void> issueReauthTicket(@AuthenticationPrincipal AuthUser authUser) {
        String ticket = userIdentityService.issueReauthTicket(authUser.id());
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, socialCookies.issueIntent(ticket).toString())
                .build();
    }
}
