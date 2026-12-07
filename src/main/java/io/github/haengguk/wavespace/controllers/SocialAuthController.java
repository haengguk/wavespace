package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.AuthResponseDto;
import io.github.haengguk.wavespace.dto.SocialPendingResponseDto;
import io.github.haengguk.wavespace.dto.SocialSignupRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.exceptions.ErrorResponse;
import io.github.haengguk.wavespace.oauth.SocialCookies;
import io.github.haengguk.wavespace.security.AuthCookies;
import io.github.haengguk.wavespace.security.ClientIpResolver;
import io.github.haengguk.wavespace.services.AuthService.AuthResult;
import io.github.haengguk.wavespace.services.SocialAuthService;
import io.github.haengguk.wavespace.services.SocialSignupService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/auth")
public class SocialAuthController {

    private final SocialAuthService socialAuthService;
    private final SocialSignupService socialSignupService;
    private final SocialCookies socialCookies;
    private final AuthCookies authCookies;
    private final ClientIpResolver clientIpResolver;

    public SocialAuthController(
            SocialAuthService socialAuthService,
            SocialSignupService socialSignupService,
            SocialCookies socialCookies,
            AuthCookies authCookies,
            ClientIpResolver clientIpResolver) {
        this.socialAuthService = socialAuthService;
        this.socialSignupService = socialSignupService;
        this.socialCookies = socialCookies;
        this.authCookies = authCookies;
        this.clientIpResolver = clientIpResolver;
    }

    @GetMapping("/providers")
    public List<String> providers() {
        return socialAuthService.enabledProviderNames();
    }

    @GetMapping("/social/pending")
    public ResponseEntity<?> pending(
            @CookieValue(name = SocialCookies.SIGNUP_COOKIE, required = false) String signupTicket) {
        try {
            SocialPendingResponseDto body = socialSignupService.pending(signupTicket);
            return ResponseEntity.ok(body);
        } catch (BusinessException e) {
            return clearingSignupCookieOnNotFound(e);
        }
    }

    @PostMapping("/social/signup")
    public ResponseEntity<?> signup(
            @CookieValue(name = SocialCookies.SIGNUP_COOKIE, required = false) String signupTicket,
            @Valid @RequestBody SocialSignupRequestDto requestDto,
            HttpServletRequest request) {
        try {
            AuthResult result = socialSignupService.complete(signupTicket, requestDto,
                    clientIpResolver.resolve(request), request.getHeader(HttpHeaders.USER_AGENT));
            AuthResponseDto body = result.body();
            return ResponseEntity.status(HttpStatus.CREATED)
                    .header(HttpHeaders.SET_COOKIE, authCookies.issue(result.refreshToken()).toString())
                    .header(HttpHeaders.SET_COOKIE, socialCookies.clearSignup().toString())
                    .body(body);
        } catch (BusinessException e) {
            return clearingSignupCookieOnNotFound(e);
        }
    }

    // 만료됐거나 위조된 가입 쿠키를 브라우저가 계속 보내지 않도록 함께 삭제. 그 밖의 오류는 공통 처리기로 넘김
    private ResponseEntity<?> clearingSignupCookieOnNotFound(BusinessException e) {
        if (e.getErrorCode() != ErrorCode.NOT_FOUND) {
            throw e;
        }
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .header(HttpHeaders.SET_COOKIE, socialCookies.clearSignup().toString())
                .body(new ErrorResponse(e.getErrorCode(), e.getMessage()));
    }
}
