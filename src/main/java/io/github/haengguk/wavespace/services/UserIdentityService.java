package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.SocialProvider;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.models.UserIdentity;
import io.github.haengguk.wavespace.repositories.UserIdentityRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// 로그인한 사용자의 소셜 연결 관리(연결 시작 티켓 발급, 해제)
@Service
public class UserIdentityService {

    static final String ADMIN_LINK_MESSAGE = "관리자 계정에는 소셜 계정을 연결할 수 없습니다.";
    static final String LAST_LOGIN_METHOD_MESSAGE = "비밀번호를 먼저 설정해 주세요.";
    static final String PASSWORD_ACCOUNT_REAUTH_MESSAGE = "비밀번호가 있는 계정은 현재 비밀번호로 확인해 주세요.";

    private final UserRepository userRepository;
    private final UserIdentityRepository userIdentityRepository;
    private final SocialIntentStore socialIntentStore;
    private final RateLimiter rateLimiter;

    public UserIdentityService(
            UserRepository userRepository,
            UserIdentityRepository userIdentityRepository,
            SocialIntentStore socialIntentStore,
            RateLimiter rateLimiter) {
        this.userRepository = userRepository;
        this.userIdentityRepository = userIdentityRepository;
        this.socialIntentStore = socialIntentStore;
        this.rateLimiter = rateLimiter;
    }

    // 반환값은 쿠키에 담을 티켓 원문
    public String issueLinkTicket(Long userId) {
        rateLimiter.consume(RateLimitRule.SOCIAL_LINK_TICKET_USER, String.valueOf(userId));
        User user = userRepository.findById(userId)
                .filter(found -> !found.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        // 연결은 비밀번호를 다시 묻지 않아, 잠깐 훔친 토큰이 관리자 로그인 수단으로 굳어지는 것을 차단
        if (user.isAdmin()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, ADMIN_LINK_MESSAGE);
        }
        return socialIntentStore.issue(userId, SocialIntentStore.Purpose.LINK);
    }

    // 비밀번호 없는 계정이 민감 작업 전에 연결된 소셜 계정으로 다시 로그인하기 위한 티켓. 반환값은 쿠키에 담을 원문
    public String issueReauthTicket(Long userId) {
        rateLimiter.consume(RateLimitRule.SOCIAL_LINK_TICKET_USER, String.valueOf(userId));
        User user = userRepository.findById(userId)
                .filter(found -> !found.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        if (user.hasPassword()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, PASSWORD_ACCOUNT_REAUTH_MESSAGE);
        }
        return socialIntentStore.issue(userId, SocialIntentStore.Purpose.REAUTH);
    }

    // 동시에 두 연결을 해제해 로그인 수단이 하나도 안 남는 일이 없도록 사용자 행을 잠근 뒤 판단
    @Transactional
    public void unlink(Long userId, String providerName) {
        SocialProvider provider = SocialProvider.fromRegistrationId(providerName)
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST, "지원하지 않는 로그인 방식입니다."));
        User user = userRepository.findByIdForUpdate(userId)
                .filter(found -> !found.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        UserIdentity identity = userIdentityRepository.findByUserIdAndProvider(userId, provider)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "연결되어 있지 않은 로그인 방식입니다."));

        boolean otherMethodRemains = user.hasPassword() || userIdentityRepository.countByUserId(userId) > 1;
        if (!otherMethodRemains) {
            throw new BusinessException(ErrorCode.CONFLICT, LAST_LOGIN_METHOD_MESSAGE);
        }
        userIdentityRepository.delete(identity);
    }
}
