package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.AuthResponseDto;
import io.github.haengguk.wavespace.dto.AuthUserDto;
import io.github.haengguk.wavespace.dto.LoginRequestDto;
import io.github.haengguk.wavespace.dto.SignupRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserIdentityRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.security.AccountSuspensions;
import io.github.haengguk.wavespace.security.EmailVerificationPolicy;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import io.github.haengguk.wavespace.validation.EmailAddresses;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
public class AuthService {

    public static final String LOGIN_FAILED_MESSAGE = "아이디 또는 비밀번호가 올바르지 않습니다.";

    private final UserRepository userRepository;
    private final UserIdentityRepository userIdentityRepository;
    private final UserService userService;
    private final RefreshTokenService refreshTokenService;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;
    private final RateLimiter rateLimiter;
    private final EmailVerificationService emailVerificationService;
    private final VisitRecorder visitRecorder;
    private final EmailVerificationPolicy emailVerificationPolicy;
    private final Clock clock;
    // 없는 아이디도 bcrypt 비교를 거치게 해 응답 시간으로 계정 존재 여부가 드러나지 않도록 함
    private final String dummyPasswordHash;

    public AuthService(
            UserRepository userRepository,
            UserIdentityRepository userIdentityRepository,
            UserService userService,
            RefreshTokenService refreshTokenService,
            PasswordEncoder passwordEncoder,
            JwtUtil jwtUtil,
            RateLimiter rateLimiter,
            EmailVerificationService emailVerificationService,
            VisitRecorder visitRecorder,
            EmailVerificationPolicy emailVerificationPolicy,
            Clock clock) {
        this.userRepository = userRepository;
        this.userIdentityRepository = userIdentityRepository;
        this.userService = userService;
        this.refreshTokenService = refreshTokenService;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
        this.rateLimiter = rateLimiter;
        this.emailVerificationService = emailVerificationService;
        this.visitRecorder = visitRecorder;
        this.emailVerificationPolicy = emailVerificationPolicy;
        this.clock = clock;
        this.dummyPasswordHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    public void signup(SignupRequestDto request, String clientIp) {
        rateLimiter.consume(RateLimitRule.SIGNUP_IP, clientIp);
        Long userId = userService.signup(request);
        // 비밀번호 가입은 세션을 열지 않아 로그인 전까지 방문이 비므로 가입한 날을 방문으로 기록
        visitRecorder.record(userId);
        // 메일 준비에 실패해도 가입은 이미 끝났으므로 실패로 돌려주지 않음. 사용자는 인증 메일 다시 보내기로 회복
        try {
            emailVerificationService.sendForSignup(userId);
        } catch (RuntimeException e) {
            log.warn("가입 인증 메일 준비 실패: {}", e.getClass().getSimpleName());
        }
    }

    // bcrypt 비교 동안 DB 연결을 잡지 않도록 이 메서드 자체는 트랜잭션 밖에서 실행
    public AuthResult login(LoginRequestDto request, String clientIp, String userAgent) {
        rateLimiter.consume(RateLimitRule.LOGIN_ATTEMPT_IP, clientIp);
        // 키는 입력한 로그인 아이디·이메일. 공개된 사용자 이름만으로는 남의 계정을 잠글 수 없음
        String accountKey = request.getLoginId().trim().toLowerCase(Locale.ROOT);
        rateLimiter.assertNotExceeded(RateLimitRule.LOGIN_FAILURE_ACCOUNT, accountKey);

        Optional<User> found = findLoginTarget(request.getLoginId());
        // 비밀번호가 없는 소셜 계정도 더미 해시와 비교해 응답 시간과 실패 문구를 일반 실패와 같게 유지
        String storedHash = found.filter(User::hasPassword).map(User::getPassword).orElse(dummyPasswordHash);
        boolean matches = passwordEncoder.matches(request.getPassword(), storedHash);
        if (found.isEmpty() || !found.get().hasPassword() || !matches) {
            rateLimiter.record(RateLimitRule.LOGIN_FAILURE_ACCOUNT, accountKey);
            throw new BusinessException(ErrorCode.UNAUTHORIZED, LOGIN_FAILED_MESSAGE);
        }

        rateLimiter.reset(RateLimitRule.LOGIN_FAILURE_ACCOUNT, accountKey);
        // 비밀번호 확인 뒤에만 정지를 알려 계정 존재·정지 여부가 제3자에게 드러나지 않게 함
        User user = found.get();
        if (user.isSuspendedAt(LocalDateTime.now(clock))) {
            throw AccountSuspensions.exception(user);
        }
        return openSession(user, userAgent);
    }

    // 로그인 직후의 새 세션(리프레시 family 시작 + 액세스 토큰). 비밀번호 로그인과 소셜 가입 완료가 함께 사용
    public AuthResult openSession(User user, String userAgent) {
        String refreshToken = refreshTokenService.issue(user.getId(), userAgent);
        return new AuthResult(accessResponse(user), refreshToken);
    }

    public AuthResult refresh(String rawRefreshToken, String clientIp, String userAgent) {
        rateLimiter.consume(RateLimitRule.REFRESH_IP, clientIp);
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, RefreshTokenService.INVALID_SESSION_MESSAGE);
        }
        RefreshTokenService.Rotation rotation = refreshTokenService.rotate(rawRefreshToken, userAgent);
        return new AuthResult(accessResponse(rotation.user()), rotation.newToken());
    }

    public void logout(String rawRefreshToken) {
        if (rawRefreshToken != null && !rawRefreshToken.isBlank()) {
            refreshTokenService.revokeFamilyOf(rawRefreshToken);
        }
    }

    public void revokeAllSessions(Long userId) {
        refreshTokenService.revokeAll(userId);
    }

    // @가 있으면 인증된 이메일로 먼저 찾음. 규칙 이전에 만든 아이디에 @가 있을 수 있어 못 찾으면 로그인 아이디로도 조회.
    // 사용자 이름으로는 찾지 않음
    private Optional<User> findLoginTarget(String input) {
        if (input.indexOf('@') >= 0) {
            Optional<User> byEmail = userRepository.findActiveByVerifiedEmail(EmailAddresses.normalize(input));
            if (byEmail.isPresent()) {
                return byEmail;
            }
        }
        return userRepository.findByLoginIdLower(input).filter(user -> !user.isWithdrawn());
    }

    private AuthResponseDto accessResponse(User user) {
        return AuthResponseDto.bearer(jwtUtil.createJwtToken(user.getId()), jwtUtil.accessTtlSeconds(),
                AuthUserDto.from(user, userIdentityRepository.findLinkedProviderNames(user.getId()),
                        emailVerificationPolicy.isPending(user)));
    }

    // refreshToken이 null이면 쿠키를 새로 심지 않음(유예 구간의 중복 갱신)
    public record AuthResult(AuthResponseDto body, String refreshToken) {
    }
}
