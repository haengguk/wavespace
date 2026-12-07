package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.exceptions.ApiErrorWriter;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Set;

// 쿠키만으로 동작하는 엔드포인트의 CSRF 방어. SameSite=Strict와 겹쳐 쓰는 이중 방어
public class CookieOriginFilter extends OncePerRequestFilter {

    static final Set<String> COOKIE_ENDPOINTS = Set.of(
            "/api/auth/refresh", "/api/auth/logout", "/api/auth/social/signup");

    private final CorsConfiguration originMatcher = new CorsConfiguration();

    public CookieOriginFilter(List<String> allowedOriginPatterns) {
        originMatcher.setAllowedOriginPatterns(allowedOriginPatterns);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !HttpMethod.POST.matches(request.getMethod()) || !COOKIE_ENDPOINTS.contains(request.getRequestURI());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String origin = request.getHeader(HttpHeaders.ORIGIN);
        if (origin == null || originMatcher.checkOrigin(origin) == null) {
            ApiErrorWriter.write(response, ErrorCode.FORBIDDEN, "허용되지 않은 요청 출처입니다.");
            return;
        }
        chain.doFilter(request, response);
    }
}
