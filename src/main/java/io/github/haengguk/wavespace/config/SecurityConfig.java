package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.exceptions.ApiErrorWriter;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.oauth.SocialLoginSecurity;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.security.EmailVerificationPolicy;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtUtil jwtUtil;
    private final UserRepository userRepository;
    private final EmailVerificationPolicy emailVerificationPolicy;
    private final Clock clock;

    private final ObjectProvider<SocialLoginSecurity> socialLoginSecurity;
    private final List<String> allowedOriginPatterns;

    public SecurityConfig(
            JwtUtil jwtUtil,
            UserRepository userRepository,
            EmailVerificationPolicy emailVerificationPolicy,
            Clock clock,
            ObjectProvider<SocialLoginSecurity> socialLoginSecurity,
            @Value("${app.cors.allowed-origin-patterns}") List<String> allowedOriginPatterns) {
        this.jwtUtil = jwtUtil;
        this.userRepository = userRepository;
        this.emailVerificationPolicy = emailVerificationPolicy;
        this.clock = clock;
        this.socialLoginSecurity = socialLoginSecurity;
        this.allowedOriginPatterns = validateOriginPatterns(allowedOriginPatterns);
    }

    // 쿠키 자격 증명을 허용하므로 모든 출처를 여는 패턴이 섞이면 시작 단계에서 중단
    static List<String> validateOriginPatterns(List<String> patterns) {
        List<String> cleaned = patterns.stream()
                .map(String::trim)
                .filter(pattern -> !pattern.isEmpty())
                .toList();
        if (cleaned.isEmpty()) {
            throw new IllegalStateException("app.cors.allowed-origin-patterns에 허용할 출처를 하나 이상 지정해야 합니다.");
        }
        for (String pattern : cleaned) {
            if (pattern.equals("*") || pattern.endsWith("://*")) {
                throw new IllegalStateException(
                        "app.cors.allowed-origin-patterns에는 모든 출처를 허용하는 패턴(" + pattern + ")을 쓸 수 없습니다.");
            }
        }
        return cleaned;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http.cors(cors -> cors.configurationSource(corsConfigurationSource()));

        http.csrf(csrf -> csrf.disable());

        http.sessionManagement(session -> session
                .sessionCreationPolicy(SessionCreationPolicy.STATELESS));

        http.exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint((request, response, exception) ->
                        writeErrorResponse(response, ErrorCode.UNAUTHORIZED, "로그인이 필요합니다."))
                .accessDeniedHandler((request, response, exception) ->
                        writeErrorResponse(response, ErrorCode.FORBIDDEN, "접근 권한이 없습니다.")));

        http.authorizeHttpRequests(authz -> authz
                .requestMatchers(
                        "/actuator/health/liveness",
                        "/actuator/health/readiness")
                .permitAll()
                // 배포가 반영됐는지 밖에서 확인하는 커밋 해시. 공개 저장소라 비밀값 아님
                .requestMatchers(HttpMethod.GET, "/actuator/info").permitAll()
                .requestMatchers("/api/auth/**").permitAll()
                // 서비스 계층(AdminGuard)에서도 DB의 역할 재확인
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                // 곡 데이터는 리뷰나 추천글을 작성할 때 내부에서만 생성한다.
                .requestMatchers(HttpMethod.POST, "/api/songs").denyAll()
                .requestMatchers(HttpMethod.PUT, "/api/songs/**").denyAll()
                .requestMatchers(HttpMethod.DELETE, "/api/songs/**").denyAll()
                // 앨범 공개 조회 중 내 평가 여부(status)만 로그인 필요
                .requestMatchers(HttpMethod.GET, "/api/albums/{itunesCollectionId}/status").authenticated()
                .requestMatchers(HttpMethod.GET,
                        "/api/board/**",
                        "/api/songs/**",
                        "/api/albums/**",
                        "/api/music/**",
                        "/api/artists/**",
                        "/api/og/**",
                        "/api/reviews/**",
                        "/api/genres/**",
                        "/api/setlists/**",
                        "/api/concerts/**")
                .permitAll()
                // 회원 목록·검색·사용자 이름 확인과 사용자 번호 경로만 공개. /api/users/me 계열은 로그인 필요
                .requestMatchers(HttpMethod.GET,
                        "/api/users",
                        "/api/users/search",
                        "/api/users/username-availability",
                        "/api/users/{userId:[0-9]+}",
                        "/api/users/{userId:[0-9]+}/reviews",
                        "/api/users/{userId:[0-9]+}/rating-stats",
                        "/api/users/{userId:[0-9]+}/posts",
                        "/api/users/{userId:[0-9]+}/picks",
                        "/api/users/{userId:[0-9]+}/followers",
                        "/api/users/{userId:[0-9]+}/following",
                        "/api/users/{userId:[0-9]+}/activities",
                        "/api/users/{userId:[0-9]+}/lists",
                        "/api/users/{userId:[0-9]+}/listens",
                        "/api/users/{userId:[0-9]+}/listen-later")
                .permitAll()
                // 리스트 목록·검색·상세·댓글 조회만 공개. 쓰기와 좋아요는 로그인 필요
                .requestMatchers(HttpMethod.GET,
                        "/api/lists",
                        "/api/lists/search",
                        "/api/lists/{listId:[0-9]+}",
                        "/api/lists/{listId:[0-9]+}/comments")
                .permitAll()
                .requestMatchers(HttpMethod.GET, "/api/rankings").permitAll()
                // 알림은 받은 본인만 보므로 조회와 읽음 처리 모두 로그인이 필요하다.
                .requestMatchers("/api/notifications/**").authenticated()
                .requestMatchers("/error").permitAll()
                .anyRequest().authenticated());

        http.addFilterBefore(new CookieOriginFilter(allowedOriginPatterns),
                UsernamePasswordAuthenticationFilter.class);
        http.addFilterBefore(new JwtAuthenticationFilter(jwtUtil, userRepository, emailVerificationPolicy, clock),
                UsernamePasswordAuthenticationFilter.class);
        // 같은 위치에 등록한 필터는 등록 순서대로 실행되므로 JWT 인증 뒤에 판단
        http.addFilterBefore(new EmailVerificationGateFilter(), UsernamePasswordAuthenticationFilter.class);

        // 소셜 로그인 키가 없으면 빈이 없어 OAuth 경로 자체가 만들어지지 않음
        SocialLoginSecurity socialLogin = socialLoginSecurity.getIfAvailable();
        if (socialLogin != null) {
            socialLogin.apply(http);
        }

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();

        configuration.setAllowedOriginPatterns(allowedOriginPatterns);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"));
        configuration.setAllowedHeaders(List.of(JwtUtil.AUTHORIZATION_HEADER, HttpHeaders.CONTENT_TYPE));
        // 리프레시 쿠키(wavespace_rt)를 교차 출처 요청에 싣기 위한 설정. 허용 출처 목록에 와일드카드가 없음을 생성자에서 보장
        configuration.setAllowCredentials(true);
        // 프론트가 429 대기 시간을 읽을 수 있도록 노출
        configuration.setExposedHeaders(List.of(HttpHeaders.RETRY_AFTER));
        configuration.setMaxAge(Duration.ofHours(1));

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    private void writeErrorResponse(HttpServletResponse response, ErrorCode errorCode, String message)
            throws IOException {
        ApiErrorWriter.write(response, errorCode, message);
    }
}
