package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.services.SocialIntentStore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

// 소셜 로그인 쿠키 세 종류.
// 인가 요청 쿠키는 제공자에서 돌아오는 최상위 GET 이동에 실려야 해서 Lax, 가입 티켓과 시작 의도는 같은 사이트의 요청에만 쓰여 Strict
@Component
public class SocialCookies {

    public static final String AUTHORIZATION_REQUEST_COOKIE = "wavespace_oauth_req";
    public static final String AUTHORIZATION_REQUEST_PATH = "/api/auth/oauth2";
    public static final Duration AUTHORIZATION_REQUEST_TTL = Duration.ofMinutes(5);

    public static final String SIGNUP_COOKIE = "wavespace_social_signup";
    public static final String SIGNUP_PATH = "/api/auth/social";
    public static final Duration SIGNUP_TTL = Duration.ofMinutes(10);

    // 연결 시작 티켓. 티켓을 받은 브라우저에서만 시작할 수 있도록 주소 대신 쿠키로 전달
    public static final String INTENT_COOKIE = "wavespace_social_intent";
    public static final String INTENT_PATH = "/api/auth/oauth2/authorization";

    private final boolean secure;

    public SocialCookies(@Value("${app.auth.cookie-secure:false}") boolean secure) {
        this.secure = secure;
    }

    public ResponseCookie issueAuthorizationRequest(String value) {
        return base(AUTHORIZATION_REQUEST_COOKIE, value, AUTHORIZATION_REQUEST_PATH, "Lax")
                .maxAge(AUTHORIZATION_REQUEST_TTL).build();
    }

    public ResponseCookie clearAuthorizationRequest() {
        return base(AUTHORIZATION_REQUEST_COOKIE, "", AUTHORIZATION_REQUEST_PATH, "Lax").maxAge(Duration.ZERO).build();
    }

    public ResponseCookie issueSignup(String value) {
        return base(SIGNUP_COOKIE, value, SIGNUP_PATH, "Strict").maxAge(SIGNUP_TTL).build();
    }

    public ResponseCookie clearSignup() {
        return base(SIGNUP_COOKIE, "", SIGNUP_PATH, "Strict").maxAge(Duration.ZERO).build();
    }

    public ResponseCookie issueIntent(String value) {
        return base(INTENT_COOKIE, value, INTENT_PATH, "Strict").maxAge(SocialIntentStore.TTL).build();
    }

    public ResponseCookie clearIntent() {
        return base(INTENT_COOKIE, "", INTENT_PATH, "Strict").maxAge(Duration.ZERO).build();
    }

    private ResponseCookie.ResponseCookieBuilder base(String name, String value, String path, String sameSite) {
        return ResponseCookie.from(name, value)
                .httpOnly(true)
                .secure(secure)
                .sameSite(sameSite)
                .path(path);
    }
}
