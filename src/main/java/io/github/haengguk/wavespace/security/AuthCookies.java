package io.github.haengguk.wavespace.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

// 리프레시 토큰 쿠키. Path를 /api/auth로 좁혀 다른 API 요청에는 실리지 않음
@Component
public class AuthCookies {

    public static final String REFRESH_COOKIE_NAME = "wavespace_rt";
    public static final String REFRESH_COOKIE_PATH = "/api/auth";

    private final boolean secure;
    private final Duration refreshTtl;

    public AuthCookies(
            @Value("${app.auth.cookie-secure:false}") boolean secure,
            @Value("${app.auth.refresh-ttl:30d}") Duration refreshTtl) {
        this.secure = secure;
        this.refreshTtl = refreshTtl;
    }

    public ResponseCookie issue(String refreshToken) {
        return base(refreshToken).maxAge(refreshTtl).build();
    }

    public ResponseCookie clear() {
        return base("").maxAge(Duration.ZERO).build();
    }

    private ResponseCookie.ResponseCookieBuilder base(String value) {
        return ResponseCookie.from(REFRESH_COOKIE_NAME, value)
                .httpOnly(true)
                .secure(secure)
                .sameSite("Strict")
                .path(REFRESH_COOKIE_PATH);
    }
}
