package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.oauth.SocialCookies;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.UserIdentityService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users/me/identities")
public class UserIdentityController {

    private final UserIdentityService userIdentityService;
    private final SocialCookies socialCookies;

    public UserIdentityController(UserIdentityService userIdentityService, SocialCookies socialCookies) {
        this.userIdentityService = userIdentityService;
        this.socialCookies = socialCookies;
    }

    // 티켓은 본문이 아닌 쿠키로만 전달. 주소에 실린 티켓은 다른 브라우저로 옮겨 남의 소셜 계정을 연결시키는 데 쓰일 수 있음
    @PostMapping("/link-ticket")
    public ResponseEntity<Void> issueLinkTicket(@AuthenticationPrincipal AuthUser authUser) {
        String ticket = userIdentityService.issueLinkTicket(authUser.id());
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, socialCookies.issueIntent(ticket).toString())
                .build();
    }

    @DeleteMapping("/{provider}")
    public ResponseEntity<Void> unlink(@AuthenticationPrincipal AuthUser authUser, @PathVariable String provider) {
        userIdentityService.unlink(authUser.id(), provider);
        return ResponseEntity.noContent().build();
    }
}
