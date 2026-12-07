package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.security.AuthCookies;
import io.github.haengguk.wavespace.services.SocialAuthService;
import io.github.haengguk.wavespace.services.SocialAuthService.LinkResult;
import io.github.haengguk.wavespace.services.SocialAuthService.LoginOutcome;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;

import java.io.IOException;

// 제공자 인증이 끝난 뒤 로그인·가입 대기·연결로 갈라 프론트엔드 화면으로 돌려보냄.
// 어느 경로에서도 토큰을 주소에 싣지 않고, 로그인 결과는 쿠키로만 전달
@Slf4j
public class SocialLoginSuccessHandler implements AuthenticationSuccessHandler {

    private final SocialProfileExtractor profileExtractor;
    private final SocialAuthService socialAuthService;
    private final AuthCookies authCookies;
    private final SocialCookies socialCookies;
    private final SocialRedirects redirects;

    public SocialLoginSuccessHandler(SocialProfileExtractor profileExtractor, SocialAuthService socialAuthService,
            AuthCookies authCookies, SocialCookies socialCookies, SocialRedirects redirects) {
        this.profileExtractor = profileExtractor;
        this.socialAuthService = socialAuthService;
        this.authCookies = authCookies;
        this.socialCookies = socialCookies;
        this.redirects = redirects;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
            Authentication authentication) throws IOException {
        Long linkUserId = linkUserOf(request);
        try {
            SocialProfile profile = profileExtractor.extract((OAuth2AuthenticationToken) authentication);
            if (linkUserId != null) {
                handleLink(linkUserId, profile, response);
            } else {
                handleLogin(profile, request, response);
            }
        } catch (SocialLoginException e) {
            redirectFailure(response, linkUserId, e.getFailure());
        } catch (RuntimeException e) {
            // 제공자 응답 내용과 토큰이 로그에 남지 않도록 예외 종류만 기록
            log.warn("소셜 로그인 처리 실패: {}", e.getClass().getSimpleName());
            redirectFailure(response, linkUserId, SocialLoginFailure.FAILED);
        }
    }

    private void handleLogin(SocialProfile profile, HttpServletRequest request, HttpServletResponse response)
            throws IOException {
        String next = nextOf(request);
        LoginOutcome outcome = socialAuthService.login(profile, request.getHeader(HttpHeaders.USER_AGENT));
        if (outcome instanceof LoginOutcome.Existing existing) {
            response.addHeader(HttpHeaders.SET_COOKIE, authCookies.issue(existing.refreshToken()).toString());
            response.sendRedirect(redirects.loggedIn(next));
        } else if (outcome instanceof LoginOutcome.NewAccount newAccount) {
            response.addHeader(HttpHeaders.SET_COOKIE, socialCookies.issueSignup(newAccount.signupTicket()).toString());
            response.sendRedirect(redirects.signupRequired(next));
        }
    }

    private void handleLink(Long userId, SocialProfile profile, HttpServletResponse response) throws IOException {
        LinkResult result = socialAuthService.link(userId, profile);
        switch (result) {
            case LINKED -> response.sendRedirect(redirects.linked(profile.provider().registrationId()));
            case TAKEN -> response.sendRedirect(redirects.linkError("taken"));
            case ALREADY -> response.sendRedirect(redirects.linkError("already"));
        }
    }

    private void redirectFailure(HttpServletResponse response, Long linkUserId, SocialLoginFailure failure)
            throws IOException {
        response.sendRedirect(linkUserId != null ? redirects.linkError(failure.code()) : redirects.loginError(failure));
    }

    static Long linkUserOf(HttpServletRequest request) {
        Object attribute = request.getAttribute(HttpCookieOAuth2AuthorizationRequestRepository.LOADED_REQUEST_ATTRIBUTE);
        if (!(attribute instanceof OAuth2AuthorizationRequest loaded)) {
            return null;
        }
        Object value = loaded.getAttributes().get(SocialAuthorizationRequestResolver.LINK_USER_ATTRIBUTE);
        if (!(value instanceof String text)) {
            return null;
        }
        try {
            return Long.valueOf(text);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String nextOf(HttpServletRequest request) {
        Object attribute = request.getAttribute(HttpCookieOAuth2AuthorizationRequestRepository.LOADED_REQUEST_ATTRIBUTE);
        if (attribute instanceof OAuth2AuthorizationRequest loaded
                && loaded.getAttributes().get(SocialAuthorizationRequestResolver.NEXT_ATTRIBUTE) instanceof String next) {
            return SafeRedirectPath.sanitize(next);
        }
        return SafeRedirectPath.DEFAULT_PATH;
    }
}
