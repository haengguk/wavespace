package io.github.haengguk.wavespace.oauth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;

// 소셜 로그인 처리 결과를 프론트엔드 화면으로 돌려보내는 주소. 토큰은 어떤 주소에도 싣지 않음
@Component
public class SocialRedirects {

    private final String frontendBaseUrl;

    public SocialRedirects(@Value("${app.frontend-base-url}") String frontendBaseUrl) {
        this.frontendBaseUrl = frontendBaseUrl.trim().replaceAll("/+$", "");
    }

    public String loggedIn(String next) {
        return withNext("/auth/callback", next);
    }

    public String signupRequired(String next) {
        return withNext("/signup/social", next);
    }

    public String loginError(SocialLoginFailure failure) {
        return UriComponentsBuilder.fromUriString(frontendBaseUrl + "/login")
                .queryParam("oauthError", failure.code())
                .build().toUriString();
    }

    public String linked(String providerName) {
        return settings("linked", providerName);
    }

    public String linkError(String code) {
        return settings("linkError", code);
    }

    public String reauth(String code) {
        return settings("reauth", code);
    }

    private String settings(String key, String value) {
        return UriComponentsBuilder.fromUriString(frontendBaseUrl + "/profile")
                .queryParam("tab", "settings")
                .queryParam(key, value)
                .build().toUriString();
    }

    private String withNext(String path, String next) {
        // 쿼리 값은 한 번만 인코딩. next는 이미 상대 경로 검증을 거친 값
        return UriComponentsBuilder.fromUriString(frontendBaseUrl + path)
                .queryParam("next", "{next}")
                .encode()
                .buildAndExpand(SafeRedirectPath.sanitize(next))
                .toUriString();
    }
}
