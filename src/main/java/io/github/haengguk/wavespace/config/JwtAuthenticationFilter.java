package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.security.AuthUser;
import io.github.haengguk.wavespace.security.EmailVerificationPolicy;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

@Slf4j(topic = "JWT 검증 및 인가")
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtUtil jwtUtil;
    private final UserRepository userRepository;
    private final EmailVerificationPolicy emailVerificationPolicy;
    private final Clock clock;

    public JwtAuthenticationFilter(JwtUtil jwtUtil, UserRepository userRepository,
            EmailVerificationPolicy emailVerificationPolicy, Clock clock) {
        this.jwtUtil = jwtUtil;
        this.userRepository = userRepository;
        this.emailVerificationPolicy = emailVerificationPolicy;
        this.clock = clock;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String token = extractBearerToken(request);

        if (token != null) {
            try {
                Claims userInfo = jwtUtil.getUserInfoFromToken(token);
                // 사용자 ID 기반 토큰, 탈퇴 후 재가입한 같은 아이디 계정에 이전 토큰 적용 차단
                Long userId = Long.valueOf(userInfo.getSubject());

                // 정지 중인 사용자는 남은 액세스 토큰으로도 인증되지 않음
                User user = userRepository.findById(userId)
                        .filter(found -> !found.isWithdrawn())
                        .filter(found -> !found.isSuspendedAt(LocalDateTime.now(clock)))
                        .orElseThrow(() -> new IllegalArgumentException("인증할 수 없는 사용자입니다."));

                // 요청마다 DB 상태로 판단해 인증을 마치면 같은 액세스 토큰으로 바로 이용 가능
                AuthUser authUser = new AuthUser(user.getId(), user.getUsername(), user.getRole(),
                        emailVerificationPolicy.isPending(user));
                Authentication authentication = new UsernamePasswordAuthenticationToken(authUser, null,
                        List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name())));

                SecurityContext context = SecurityContextHolder.createEmptyContext();
                context.setAuthentication(authentication);
                SecurityContextHolder.setContext(context);

            } catch (Exception e) {
                // 만료되거나 잘못된 토큰은 평범한 요청이라 오류로 남기지 않는다. 보호된 API에서는 401이 된다.
                log.debug("토큰 인증 실패: {}", e.getClass().getSimpleName());
            }
        }

        filterChain.doFilter(request, response);
    }

    private String extractBearerToken(HttpServletRequest request) {
        String header = request.getHeader(JwtUtil.AUTHORIZATION_HEADER);
        if (header == null || !header.regionMatches(true, 0, JwtUtil.BEARER_PREFIX, 0, JwtUtil.BEARER_PREFIX.length())) {
            return null;
        }
        return header.substring(JwtUtil.BEARER_PREFIX.length()).trim();
    }
}