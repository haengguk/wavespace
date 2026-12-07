package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.AuthResponseDto;
import io.github.haengguk.wavespace.dto.EmailVerifyRequestDto;
import io.github.haengguk.wavespace.dto.LoginRequestDto;
import io.github.haengguk.wavespace.dto.PasswordResetConfirmDto;
import io.github.haengguk.wavespace.dto.PasswordResetRequestDto;
import io.github.haengguk.wavespace.dto.SignupRequestDto;
import io.github.haengguk.wavespace.dto.SignupResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.exceptions.ErrorResponse;
import io.github.haengguk.wavespace.security.AuthCookies;
import io.github.haengguk.wavespace.security.ClientIpResolver;
import io.github.haengguk.wavespace.services.AuthService;
import io.github.haengguk.wavespace.services.AuthService.AuthResult;
import io.github.haengguk.wavespace.services.EmailVerificationService;
import io.github.haengguk.wavespace.services.PasswordResetService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class ApiAuthController {

    private final AuthService authService;
    private final AuthCookies authCookies;
    private final ClientIpResolver clientIpResolver;
    private final EmailVerificationService emailVerificationService;
    private final PasswordResetService passwordResetService;

    public ApiAuthController(
            AuthService authService,
            AuthCookies authCookies,
            ClientIpResolver clientIpResolver,
            EmailVerificationService emailVerificationService,
            PasswordResetService passwordResetService) {
        this.authService = authService;
        this.authCookies = authCookies;
        this.clientIpResolver = clientIpResolver;
        this.emailVerificationService = emailVerificationService;
        this.passwordResetService = passwordResetService;
    }

    @PostMapping("/signup")
    public ResponseEntity<SignupResponseDto> signup(
            @Valid @RequestBody SignupRequestDto signupRequestDto,
            HttpServletRequest request) {
        authService.signup(signupRequestDto, clientIpResolver.resolve(request));
        return ResponseEntity.status(HttpStatus.CREATED).body(new SignupResponseDto(signupRequestDto.getUsername()));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponseDto> login(
            @Valid @RequestBody LoginRequestDto loginRequestDto,
            HttpServletRequest request) {
        AuthResult result = authService.login(loginRequestDto, clientIpResolver.resolve(request), userAgentOf(request));
        return respond(result);
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(
            @CookieValue(name = AuthCookies.REFRESH_COOKIE_NAME, required = false) String refreshToken,
            HttpServletRequest request) {
        try {
            return respond(authService.refresh(refreshToken, clientIpResolver.resolve(request), userAgentOf(request)));
        } catch (BusinessException e) {
            ErrorCode errorCode = e.getErrorCode();
            if (errorCode != ErrorCode.UNAUTHORIZED && errorCode != ErrorCode.ACCOUNT_SUSPENDED) {
                throw e;
            }
            // 무효하거나 정지로 폐기된 쿠키를 브라우저가 계속 보내지 않도록 함께 삭제
            return ResponseEntity.status(errorCode.getStatus())
                    .header(HttpHeaders.SET_COOKIE, authCookies.clear().toString())
                    .body(new ErrorResponse(e.getErrorCode(), e.getMessage()));
        }
    }

    @PostMapping("/email/verify")
    public ResponseEntity<Void> verifyEmail(@Valid @RequestBody EmailVerifyRequestDto requestDto) {
        emailVerificationService.verify(requestDto.getToken());
        return ResponseEntity.noContent().build();
    }

    // 계정 존재 여부와 무관하게 항상 202
    @PostMapping("/password-reset/request")
    public ResponseEntity<Void> requestPasswordReset(
            @Valid @RequestBody PasswordResetRequestDto requestDto,
            HttpServletRequest request) {
        passwordResetService.request(requestDto.getEmail(), clientIpResolver.resolve(request));
        return ResponseEntity.accepted().build();
    }

    @PostMapping("/password-reset/confirm")
    public ResponseEntity<Void> confirmPasswordReset(@Valid @RequestBody PasswordResetConfirmDto requestDto) {
        passwordResetService.confirm(requestDto.getToken(), requestDto.getNewPassword());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @CookieValue(name = AuthCookies.REFRESH_COOKIE_NAME, required = false) String refreshToken) {
        authService.logout(refreshToken);
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, authCookies.clear().toString())
                .build();
    }

    private ResponseEntity<AuthResponseDto> respond(AuthResult result) {
        ResponseEntity.BodyBuilder builder = ResponseEntity.ok();
        if (result.refreshToken() != null) {
            builder.header(HttpHeaders.SET_COOKIE, authCookies.issue(result.refreshToken()).toString());
        }
        return builder.body(result.body());
    }

    private String userAgentOf(HttpServletRequest request) {
        return request.getHeader(HttpHeaders.USER_AGENT);
    }
}
