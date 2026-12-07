package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.LoginRequestDto;
import io.github.haengguk.wavespace.dto.SignupRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.exceptions.RateLimitExceededException;
import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserIdentityRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.EmailVerificationPolicy;
import io.github.haengguk.wavespace.security.RateLimiter;
import io.github.haengguk.wavespace.services.AuthService.AuthResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTests {

    private static final String DUMMY_HASH = "dummy-hash";
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-01T03:00:00Z"), ClockConfig.SERVICE_ZONE);

    @Mock
    private UserRepository userRepository;
    @Mock
    private UserIdentityRepository userIdentityRepository;
    @Mock
    private UserService userService;
    @Mock
    private RefreshTokenService refreshTokenService;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private JwtUtil jwtUtil;
    @Mock
    private RateLimiter rateLimiter;
    @Mock
    private EmailVerificationService emailVerificationService;
    @Mock
    private VisitRecorder visitRecorder;

    private AuthService authService;
    private User user;

    @BeforeEach
    void setUp() {
        when(passwordEncoder.encode(anyString())).thenReturn(DUMMY_HASH);
        authService = new AuthService(userRepository, userIdentityRepository, userService, refreshTokenService,
                passwordEncoder, jwtUtil,
                rateLimiter, emailVerificationService, visitRecorder, new EmailVerificationPolicy(true), CLOCK);
        user =new User("musicfan", "encoded");
        user.setId(1L);
    }

    @Test
    void 아이디가_없거나_비밀번호가_틀리면_같은_인증_오류로_응답한다() {
        when(userRepository.findByLoginIdLower("nobody")).thenReturn(Optional.empty());
        when(userRepository.findByLoginIdLower("musicfan")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(anyString(), anyString())).thenReturn(false);

        assertThatThrownBy(() -> authService.login(request("nobody", "password-1"), "ip", "ua"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.UNAUTHORIZED)
                .hasMessage(AuthService.LOGIN_FAILED_MESSAGE);
        assertThatThrownBy(() -> authService.login(request("musicfan", "wrong-password"), "ip", "ua"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.UNAUTHORIZED)
                .hasMessage(AuthService.LOGIN_FAILED_MESSAGE);

        verify(jwtUtil, never()).createJwtToken(anyLong());
        verify(refreshTokenService, never()).issue(anyLong(), any());
    }

    @Test
    void 없는_아이디도_bcrypt_비교를_거쳐_응답_시간으로_존재_여부가_드러나지_않는다() {
        when(userRepository.findByLoginIdLower("nobody")).thenReturn(Optional.empty());
        when(passwordEncoder.matches("password-1", DUMMY_HASH)).thenReturn(false);

        assertThatThrownBy(() -> authService.login(request("nobody", "password-1"), "ip", "ua"))
                .isInstanceOf(BusinessException.class);

        verify(passwordEncoder).matches("password-1", DUMMY_HASH);
    }

    @Test
    void 탈퇴한_계정은_비밀번호가_맞아도_같은_오류로_거절한다() {
        user.withdraw("unusable");
        when(userRepository.findByLoginIdLower("musicfan")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password-1", DUMMY_HASH)).thenReturn(false);

        assertThatThrownBy(() -> authService.login(request("musicfan", "password-1"), "ip", "ua"))
                .isInstanceOf(BusinessException.class)
                .hasMessage(AuthService.LOGIN_FAILED_MESSAGE);
    }

    @Test
    void 실패는_입력한_아이디를_소문자로_바꿔_세고_성공하면_초기화한다() {
        when(userRepository.findByLoginIdLower(" MusicFan ")).thenReturn(Optional.empty());
        when(passwordEncoder.matches(anyString(), anyString())).thenReturn(false);

        assertThatThrownBy(() -> authService.login(request(" MusicFan ", "password-1"), "ip", "ua"))
                .isInstanceOf(BusinessException.class);

        verify(rateLimiter).consume(RateLimitRule.LOGIN_ATTEMPT_IP, "ip");
        verify(rateLimiter).assertNotExceeded(RateLimitRule.LOGIN_FAILURE_ACCOUNT, "musicfan");
        verify(rateLimiter).record(RateLimitRule.LOGIN_FAILURE_ACCOUNT, "musicfan");
    }

    @Test
    void 로그인에_성공하면_리프레시_토큰을_발급하고_실패_횟수를_초기화한다() {
        when(userRepository.findByLoginIdLower("musicfan")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password-1", "encoded")).thenReturn(true);
        when(refreshTokenService.issue(1L, "ua")).thenReturn("raw-refresh");
        when(jwtUtil.createJwtToken(1L)).thenReturn("access");
        when(jwtUtil.accessTtlSeconds()).thenReturn(900L);

        AuthResult result = authService.login(request("musicfan", "password-1"), "ip", "ua");

        assertThat(result.refreshToken()).isEqualTo("raw-refresh");
        assertThat(result.body().accessToken()).isEqualTo("access");
        assertThat(result.body().expiresIn()).isEqualTo(900);
        assertThat(result.body().user().username()).isEqualTo("musicfan");
        verify(rateLimiter).reset(RateLimitRule.LOGIN_FAILURE_ACCOUNT, "musicfan");
        verify(rateLimiter, never()).record(any(), anyString());
    }

    @Test
    void 아이디_잠금이_걸려_있으면_비밀번호를_비교하지_않고_거절한다() {
        doThrow(new RateLimitExceededException(30))
                .when(rateLimiter).assertNotExceeded(RateLimitRule.LOGIN_FAILURE_ACCOUNT, "musicfan");

        assertThatThrownBy(() -> authService.login(request("musicfan", "password-1"), "ip", "ua"))
                .isInstanceOf(RateLimitExceededException.class);

        verify(userRepository, never()).findByLoginIdLower(anyString());
        verify(passwordEncoder, never()).matches(anyString(), anyString());
    }

    @Test
    void 쿠키_없는_갱신은_횟수를_세고_401로_거절한다() {
        assertThatThrownBy(() -> authService.refresh(null, "ip", "ua"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.UNAUTHORIZED);
        assertThatThrownBy(() -> authService.refresh("  ", "ip", "ua"))
                .isInstanceOf(BusinessException.class);

        verify(rateLimiter, times(2)).consume(RateLimitRule.REFRESH_IP, "ip");
        verify(refreshTokenService, never()).rotate(anyString(), any());
    }

    @Test
    void 가입은_IP별_횟수를_센_뒤_위임한다() {
        SignupRequestDto request = new SignupRequestDto();
        request.setLoginId("musicfan");
        request.setPassword("password-1");

        when(userService.signup(request)).thenReturn(1L);

        authService.signup(request, "ip");

        verify(rateLimiter).consume(eq(RateLimitRule.SIGNUP_IP), eq("ip"));
        verify(userService).signup(request);
        verify(visitRecorder).record(1L);
        verify(emailVerificationService).sendForSignup(1L);
    }

    @Test
    void 인증_메일_준비가_실패해도_가입은_성공으로_끝난다() {
        SignupRequestDto request = new SignupRequestDto();
        when(userService.signup(request)).thenReturn(1L);
        doThrow(new IllegalStateException("mail down")).when(emailVerificationService).sendForSignup(1L);

        authService.signup(request, "ip");

        verify(emailVerificationService).sendForSignup(1L);
    }

    @Test
    void 가입이_실패하면_인증_메일을_준비하지_않는다() {
        SignupRequestDto request = new SignupRequestDto();
        when(userService.signup(request)).thenThrow(new BusinessException(ErrorCode.CONFLICT, "dup"));

        assertThatThrownBy(() -> authService.signup(request, "ip")).isInstanceOf(BusinessException.class);

        verify(emailVerificationService, never()).sendForSignup(anyLong());
        verify(visitRecorder, never()).record(anyLong());
    }

    @Test
    void 골뱅이가_있는_입력은_인증된_이메일로_먼저_찾는다() {
        when(userRepository.findActiveByVerifiedEmail("fan@mail.test")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password-1", "encoded")).thenReturn(true);
        when(refreshTokenService.issue(1L, "ua")).thenReturn("raw-refresh");
        when(jwtUtil.createJwtToken(1L)).thenReturn("access");

        AuthResult result = authService.login(request(" Fan@Mail.test ", "password-1"), "ip", "ua");

        assertThat(result.body().user().username()).isEqualTo("musicfan");
        verify(userRepository, never()).findByLoginIdLower(anyString());
    }

    @Test
    void 골뱅이가_있어도_인증된_이메일이_없으면_아이디로_다시_찾는다() {
        User atUser = new User("a@b", "encoded");
        atUser.setId(2L);
        when(userRepository.findActiveByVerifiedEmail("a@b")).thenReturn(Optional.empty());
        when(userRepository.findByLoginIdLower("a@b")).thenReturn(Optional.of(atUser));
        when(passwordEncoder.matches("password-1", "encoded")).thenReturn(true);
        when(refreshTokenService.issue(2L, "ua")).thenReturn("raw-refresh");
        when(jwtUtil.createJwtToken(2L)).thenReturn("access");

        AuthResult result = authService.login(request("a@b", "password-1"), "ip", "ua");

        assertThat(result.body().user().username()).isEqualTo("a@b");
    }

    @Test
    void 아이디_입력은_이메일_조회를_거치지_않는다() {
        when(userRepository.findByLoginIdLower("musicfan")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password-1", "encoded")).thenReturn(true);
        when(refreshTokenService.issue(1L, "ua")).thenReturn("raw-refresh");
        when(jwtUtil.createJwtToken(1L)).thenReturn("access");

        authService.login(request("musicfan", "password-1"), "ip", "ua");

        verify(userRepository, never()).findActiveByVerifiedEmail(anyString());
    }

    @Test
    void 비밀번호가_없는_소셜_계정은_더미_해시와_비교하고_일반_실패와_같은_오류로_거절한다() {
        User social = User.socialSignup("socialfan", SocialProvider.GOOGLE);
        social.setId(2L);
        when(userRepository.findByLoginIdLower("socialfan")).thenReturn(Optional.of(social));
        // 더미 해시와 우연히 일치하더라도 비밀번호가 없는 계정은 통과시키지 않음
        when(passwordEncoder.matches("password-1", DUMMY_HASH)).thenReturn(true);

        assertThatThrownBy(() -> authService.login(request("socialfan", "password-1"), "ip", "ua"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.UNAUTHORIZED)
                .hasMessage(AuthService.LOGIN_FAILED_MESSAGE);

        verify(passwordEncoder).matches("password-1", DUMMY_HASH);
        verify(rateLimiter).record(RateLimitRule.LOGIN_FAILURE_ACCOUNT, "socialfan");
        verify(refreshTokenService, never()).issue(anyLong(), any());
    }

    @Test
    void 로그인_응답에_비밀번호_유무와_연결된_제공자를_싣는다() {
        when(userRepository.findByLoginIdLower("musicfan")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password-1", "encoded")).thenReturn(true);
        when(refreshTokenService.issue(1L, "ua")).thenReturn("raw-refresh");
        when(jwtUtil.createJwtToken(1L)).thenReturn("access");
        when(userIdentityRepository.findLinkedProviderNames(1L)).thenReturn(List.of("google"));

        AuthResult result = authService.login(request("musicfan", "password-1"), "ip", "ua");

        assertThat(result.body().user().hasPassword()).isTrue();
        assertThat(result.body().user().linkedProviders()).containsExactly("google");
    }

    @Test
    void 정지된_계정은_비밀번호가_맞으면_정지_기한과_함께_403으로_거절하고_세션을_만들지_않는다() {
        user.suspend(LocalDateTime.of(2026, 12, 8, 12, 30), "욕설");
        when(userRepository.findByLoginIdLower("musicfan")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password-1", "encoded")).thenReturn(true);

        assertThatThrownBy(() -> authService.login(request("musicfan", "password-1"), "ip", "ua"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.ACCOUNT_SUSPENDED)
                .hasMessage("2026년 12월 8일 12:30까지 이용이 정지된 계정입니다.");

        verify(refreshTokenService, never()).issue(anyLong(), any());
        verify(jwtUtil, never()).createJwtToken(anyLong());
    }

    @Test
    void 정지된_계정도_비밀번호가_틀리면_일반_실패_문구로_정지_여부를_드러내지_않는다() {
        user.suspend(User.INDEFINITE_SUSPENSION, "스팸");
        when(userRepository.findByLoginIdLower("musicfan")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("wrong-password", "encoded")).thenReturn(false);

        assertThatThrownBy(() -> authService.login(request("musicfan", "wrong-password"), "ip", "ua"))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.UNAUTHORIZED)
                .hasMessage(AuthService.LOGIN_FAILED_MESSAGE);
    }

    @Test
    void 정지_기한이_지난_계정은_그대로_로그인한다() {
        user.suspend(LocalDateTime.of(2026, 11, 30, 0, 0), "기한 지남");
        when(userRepository.findByLoginIdLower("musicfan")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("password-1", "encoded")).thenReturn(true);
        when(refreshTokenService.issue(1L, "ua")).thenReturn("raw-refresh");

        assertThat(authService.login(request("musicfan", "password-1"), "ip", "ua").refreshToken())
                .isEqualTo("raw-refresh");
    }

    private LoginRequestDto request(String username, String password) {
        LoginRequestDto request = new LoginRequestDto();
        request.setLoginId(username);
        request.setPassword(password);
        return request;
    }
}
