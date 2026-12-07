package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.LinkTicketResponseDto;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.services.UserIdentityService;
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

    public UserIdentityController(UserIdentityService userIdentityService) {
        this.userIdentityService = userIdentityService;
    }

    @PostMapping("/link-ticket")
    public LinkTicketResponseDto issueLinkTicket(@AuthenticationPrincipal AuthUser authUser) {
        return userIdentityService.issueLinkTicket(authUser.id());
    }

    @DeleteMapping("/{provider}")
    public ResponseEntity<Void> unlink(@AuthenticationPrincipal AuthUser authUser, @PathVariable String provider) {
        userIdentityService.unlink(authUser.id(), provider);
        return ResponseEntity.noContent().build();
    }
}
