package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.exceptions.ApiErrorWriter;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.security.AuthUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpMethod;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;

// 이메일 인증 전인 비밀번호 가입 계정의 변경 요청 차단. 조회와 인증·계정 보안 조치에 필요한 경로만 허용
public class EmailVerificationGateFilter extends OncePerRequestFilter {

    static final String MESSAGE = "이메일 인증을 마친 뒤 이용할 수 있어요.";

    private static final String AUTH_PREFIX = "/api/auth/";
    private static final Set<String> READ_METHODS = Set.of(
            HttpMethod.GET.name(), HttpMethod.HEAD.name(), HttpMethod.OPTIONS.name());
    // 재발송·주소 변경으로 인증을 마칠 수 있어야 하고, 비밀번호 변경·전체 로그아웃·탈퇴는 계정 보호 수단이라 허용
    private static final Set<String> ALLOWED = Set.of(
            "POST /api/users/me/email/verification",
            "PUT /api/users/me/email",
            "PUT /api/users/me",
            "POST /api/users/me/sessions/revoke-all",
            "POST /api/users/me/withdrawal");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (isPending() && !isAllowed(request)) {
            ApiErrorWriter.write(response, ErrorCode.EMAIL_NOT_VERIFIED, MESSAGE);
            return;
        }
        chain.doFilter(request, response);
    }

    private static boolean isPending() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null
                && authentication.getPrincipal() instanceof AuthUser user
                && user.emailVerificationPending();
    }

    private static boolean isAllowed(HttpServletRequest request) {
        String method = request.getMethod();
        String path = request.getRequestURI();
        return READ_METHODS.contains(method)
                || path.startsWith(AUTH_PREFIX)
                || ALLOWED.contains(method + " " + path);
    }
}
