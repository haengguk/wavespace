package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.models.UserIdentity;
import io.github.haengguk.wavespace.oauth.SocialLoginFailure;
import io.github.haengguk.wavespace.oauth.SocialLoginException;
import io.github.haengguk.wavespace.oauth.SocialLoginProperties;
import io.github.haengguk.wavespace.oauth.SocialProfile;
import io.github.haengguk.wavespace.repositories.UserIdentityRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

// 제공자에서 돌아온 프로필로 "로그인 / 가입 대기 / 기존 계정에 연결"을 가르는 곳.
// 이메일이 같아도 계정을 자동으로 합치지 않음(남의 주소로 가입한 소셜 계정으로 기존 계정을 탈취하는 경로 차단)
@Service
public class SocialAuthService {

    static final Duration REAUTH_MAX_AGE = Duration.ofMinutes(5);

    private final UserIdentityRepository userIdentityRepository;
    private final UserRepository userRepository;
    private final RefreshTokenService refreshTokenService;
    private final SocialSignupTickets signupTickets;
    private final SocialUsernameSuggester usernameSuggester;
    private final SocialLoginProperties properties;
    private final RecentAuthStore recentAuthStore;
    private final Clock clock;

    public SocialAuthService(
            UserIdentityRepository userIdentityRepository,
            UserRepository userRepository,
            RefreshTokenService refreshTokenService,
            SocialSignupTickets signupTickets,
            SocialUsernameSuggester usernameSuggester,
            SocialLoginProperties properties,
            RecentAuthStore recentAuthStore,
            Clock clock) {
        this.userIdentityRepository = userIdentityRepository;
        this.userRepository = userRepository;
        this.refreshTokenService = refreshTokenService;
        this.signupTickets = signupTickets;
        this.usernameSuggester = usernameSuggester;
        this.properties = properties;
        this.recentAuthStore = recentAuthStore;
        this.clock = clock;
    }

    // 프론트가 로그인 버튼을 보일 제공자. 키가 채워진 것만
    public List<String> enabledProviderNames() {
        return properties.enabledProviders().stream().map(SocialProvider::registrationId).toList();
    }

    public LoginOutcome login(SocialProfile profile, String userAgent) {
        Optional<UserIdentity> identity = userIdentityRepository
                .findByProviderAndProviderUserId(profile.provider(), profile.providerUserId());
        if (identity.isEmpty()) {
            String suggested = usernameSuggester.suggest(profile.email(), profile.provider());
            return new LoginOutcome.NewAccount(signupTickets.issue(profile, suggested));
        }

        User user = userRepository.findById(identity.get().getUserId())
                .filter(found -> !found.isWithdrawn())
                .orElseThrow(() -> new SocialLoginException(SocialLoginFailure.FAILED));
        LocalDateTime now = LocalDateTime.now(clock);
        // 정지 계정은 리프레시 쿠키 없이 로그인 화면의 정지 안내(oauthError=suspended)로 보냄
        if (user.isSuspendedAt(now)) {
            throw new SocialLoginException(SocialLoginFailure.SUSPENDED);
        }
        UserIdentity linked = identity.get();
        linked.recordLogin(profile.email(), now);
        userIdentityRepository.save(linked);
        return new LoginOutcome.Existing(refreshTokenService.issue(user.getId(), userAgent));
    }

    // 로그인한 사용자가 시작한 연결만 여기로 옴. 이미 다른 계정에 붙은 소셜 계정은 건드리지 않음
    public LinkResult link(Long userId, SocialProfile profile) {
        User user = userRepository.findById(userId)
                .filter(found -> !found.isWithdrawn())
                .orElseThrow(() -> new SocialLoginException(SocialLoginFailure.FAILED));
        // 연결 티켓 발급 뒤 정지된 경우
        if (user.isSuspendedAt(LocalDateTime.now(clock))) {
            throw new SocialLoginException(SocialLoginFailure.SUSPENDED);
        }
        // 연결 티켓 발급 뒤 관리자가 된 경우
        if (user.isAdmin()) {
            throw new SocialLoginException(SocialLoginFailure.FAILED);
        }

        Optional<UserIdentity> existing = userIdentityRepository
                .findByProviderAndProviderUserId(profile.provider(), profile.providerUserId());
        if (existing.isPresent()) {
            return existing.get().getUserId().equals(user.getId()) ? LinkResult.ALREADY : LinkResult.TAKEN;
        }
        // 같은 제공자의 다른 계정이 이미 붙어 있으면 먼저 해제해야 함
        if (userIdentityRepository.findByUserIdAndProvider(user.getId(), profile.provider()).isPresent()) {
            return LinkResult.ALREADY;
        }
        try {
            userIdentityRepository.saveAndFlush(new UserIdentity(user.getId(), profile.provider(),
                    profile.providerUserId(), profile.email(), LocalDateTime.now(clock)));
        } catch (DataIntegrityViolationException e) {
            // 동시에 다른 계정이 같은 소셜 계정을 먼저 연결한 경우
            return LinkResult.TAKEN;
        }
        return LinkResult.LINKED;
    }

    // 재인증으로 돌아온 소셜 계정이 그 사용자에게 연결된 계정일 때만 확인 기록을 남김. 로그인·연결·가입은 하지 않음
    public ReauthResult reauthenticate(Long userId, SocialProfile profile, Instant authenticatedAt) {
        User user = userRepository.findById(userId)
                .filter(found -> !found.isWithdrawn())
                .orElseThrow(() -> new SocialLoginException(SocialLoginFailure.FAILED));
        if (user.isSuspendedAt(LocalDateTime.now(clock))) {
            throw new SocialLoginException(SocialLoginFailure.SUSPENDED);
        }
        boolean owned = userIdentityRepository
                .findByProviderAndProviderUserId(profile.provider(), profile.providerUserId())
                .map(identity -> identity.getUserId().equals(user.getId()))
                .orElse(false);
        if (!owned) {
            return ReauthResult.MISMATCH;
        }
        // 제공자가 로그인 시각을 알려 주면 남아 있던 로그인 상태로 지나온 것이 아닌지 확인
        if (authenticatedAt != null && authenticatedAt.isBefore(clock.instant().minus(REAUTH_MAX_AGE))) {
            return ReauthResult.STALE;
        }
        recentAuthStore.mark(user.getId());
        return ReauthResult.CONFIRMED;
    }

    public sealed interface LoginOutcome {

        // 이미 연결된 계정: 새 리프레시 토큰
        record Existing(String refreshToken) implements LoginOutcome {
        }

        // 처음 보는 소셜 계정: 가입 티켓
        record NewAccount(String signupTicket) implements LoginOutcome {
        }
    }

    public enum LinkResult {
        LINKED, TAKEN, ALREADY
    }

    public enum ReauthResult {
        CONFIRMED, MISMATCH, STALE
    }
}
