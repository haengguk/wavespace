package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.LinkTicketResponseDto;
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

    static final String LAST_LOGIN_METHOD_MESSAGE = "비밀번호를 먼저 설정해 주세요.";

    private final UserRepository userRepository;
    private final UserIdentityRepository userIdentityRepository;
    private final LinkTicketStore linkTicketStore;
    private final RateLimiter rateLimiter;

    public UserIdentityService(
            UserRepository userRepository,
            UserIdentityRepository userIdentityRepository,
            LinkTicketStore linkTicketStore,
            RateLimiter rateLimiter) {
        this.userRepository = userRepository;
        this.userIdentityRepository = userIdentityRepository;
        this.linkTicketStore = linkTicketStore;
        this.rateLimiter = rateLimiter;
    }

    public LinkTicketResponseDto issueLinkTicket(Long userId) {
        rateLimiter.consume(RateLimitRule.SOCIAL_LINK_TICKET_USER, String.valueOf(userId));
        userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        return new LinkTicketResponseDto(linkTicketStore.issue(userId), LinkTicketStore.TTL.toSeconds());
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
