package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.exceptions.RateLimitExceededException;
import io.github.haengguk.wavespace.security.ClientIpResolver;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import io.github.haengguk.wavespace.services.SocialIntentStore;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Optional;

// 소셜 로그인 시작 요청(브라우저 이동)을 인가 요청 리디렉션 필터보다 먼저 검사.
// 이동 요청이라 JSON 오류를 보여 줄 수 없으므로 거절은 프론트엔드 화면으로 돌려보냄
public class SocialStartFilter extends OncePerRequestFilter {

    private static final String START_PREFIX = SocialClientRegistrations.START_BASE_PATH + "/";
    private static final String INTENT_PARAM = "intent";
    private static final String LINK_INTENT = "link";
    private static final String REAUTH_INTENT = "reauth";
    private static final String LEGACY_LINK_PARAM = "link";

    private final RateLimiter rateLimiter;
    private final ClientIpResolver clientIpResolver;
    private final SocialIntentStore socialIntentStore;
    private final SocialCookies socialCookies;
    private final SocialRedirects redirects;
    private final ClientRegistrationRepository registrations;

    public SocialStartFilter(RateLimiter rateLimiter, ClientIpResolver clientIpResolver,
            SocialIntentStore socialIntentStore, SocialCookies socialCookies, SocialRedirects redirects,
            ClientRegistrationRepository registrations) {
        this.rateLimiter = rateLimiter;
        this.clientIpResolver = clientIpResolver;
        this.socialIntentStore = socialIntentStore;
        this.socialCookies = socialCookies;
        this.redirects = redirects;
        this.registrations = registrations;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !HttpMethod.GET.matches(request.getMethod()) || !request.getRequestURI().startsWith(START_PREFIX);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        try {
            rateLimiter.consume(RateLimitRule.SOCIAL_START_IP, clientIpResolver.resolve(request));
        } catch (RateLimitExceededException e) {
            response.sendRedirect(redirects.loginError(SocialLoginFailure.FAILED));
            return;
        }

        // 등록되지 않은 제공자는 인가 요청 필터가 500으로 처리해 버리므로 먼저 화면으로 돌려보냄
        String registrationId = request.getRequestURI().substring(START_PREFIX.length());
        if (registrations.findByRegistrationId(registrationId) == null) {
            response.sendRedirect(redirects.loginError(SocialLoginFailure.FAILED));
            return;
        }

        request.setAttribute(SocialAuthorizationRequestResolver.REQUEST_NEXT,
                SafeRedirectPath.sanitize(request.getParameter("redirect")));

        // 예전 화면이 주소에 싣던 티켓은 받지 않음. 그대로 진행하면 연결 대신 로그인으로 바뀌므로 연결 실패로 안내
        if (request.getParameter(LEGACY_LINK_PARAM) != null) {
            response.sendRedirect(redirects.linkError("invalid"));
            return;
        }

        String intent = request.getParameter(INTENT_PARAM);
        if (intent != null) {
            // 티켓은 시작할 때 한 번 소비. 제공자 화면에서 오래 머물러도 이어지도록 사용자는 서명한 쿠키에 묶음
            response.addHeader(HttpHeaders.SET_COOKIE, socialCookies.clearIntent().toString());
            boolean reauth = REAUTH_INTENT.equals(intent);
            Optional<Long> userId = LINK_INTENT.equals(intent) || reauth
                    ? socialIntentStore.consume(intentTicket(request),
                            reauth ? SocialIntentStore.Purpose.REAUTH : SocialIntentStore.Purpose.LINK)
                    : Optional.empty();
            if (userId.isEmpty()) {
                response.sendRedirect(reauth ? redirects.reauth("failed") : redirects.linkError("invalid"));
                return;
            }
            request.setAttribute(reauth ? SocialAuthorizationRequestResolver.REQUEST_REAUTH_USER
                    : SocialAuthorizationRequestResolver.REQUEST_LINK_USER, userId.get());
        }
        chain.doFilter(request, response);
    }

    private static String intentTicket(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (SocialCookies.INTENT_COOKIE.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }
}
