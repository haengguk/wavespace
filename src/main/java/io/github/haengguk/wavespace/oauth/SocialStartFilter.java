package io.github.haengguk.wavespace.oauth;

import io.github.haengguk.wavespace.exceptions.RateLimitExceededException;
import io.github.haengguk.wavespace.security.ClientIpResolver;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import io.github.haengguk.wavespace.services.LinkTicketStore;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpMethod;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Optional;

// 소셜 로그인 시작 요청(브라우저 이동)을 인가 요청 리디렉션 필터보다 먼저 검사.
// 이동 요청이라 JSON 오류를 보여 줄 수 없으므로 거절은 프론트엔드 화면으로 돌려보냄
public class SocialStartFilter extends OncePerRequestFilter {

    private static final String START_PREFIX = SocialClientRegistrations.START_BASE_PATH + "/";

    private final RateLimiter rateLimiter;
    private final ClientIpResolver clientIpResolver;
    private final LinkTicketStore linkTicketStore;
    private final SocialRedirects redirects;
    private final ClientRegistrationRepository registrations;

    public SocialStartFilter(RateLimiter rateLimiter, ClientIpResolver clientIpResolver,
            LinkTicketStore linkTicketStore, SocialRedirects redirects, ClientRegistrationRepository registrations) {
        this.rateLimiter = rateLimiter;
        this.clientIpResolver = clientIpResolver;
        this.linkTicketStore = linkTicketStore;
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

        String linkTicket = request.getParameter("link");
        if (linkTicket != null) {
            // 티켓은 시작할 때 한 번 소비. 제공자 화면에서 오래 머물러도 연결이 끊기지 않도록 사용자는 서명한 쿠키에 묶음
            Optional<Long> userId = linkTicketStore.consume(linkTicket);
            if (userId.isEmpty()) {
                response.sendRedirect(redirects.linkError("invalid"));
                return;
            }
            request.setAttribute(SocialAuthorizationRequestResolver.REQUEST_LINK_USER, userId.get());
        }
        chain.doFilter(request, response);
    }
}
