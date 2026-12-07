package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.SocialPendingResponseDto;
import io.github.haengguk.wavespace.dto.SocialSignupRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.models.UserIdentity;
import io.github.haengguk.wavespace.repositories.UserIdentityRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import io.github.haengguk.wavespace.services.AuthService.AuthResult;
import io.github.haengguk.wavespace.services.SocialSignupTickets.SignupTicket;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;

// 처음 보는 소셜 계정이 아이디와 약관 동의만으로 가입을 마치는 곳. 비밀번호 없는 계정이 만들어짐
@Slf4j
@Service
public class SocialSignupService {

    static final String INVALID_TICKET_MESSAGE = "가입 정보가 만료되었습니다. 소셜 로그인을 다시 시도해 주세요.";
    static final String IDENTITY_TAKEN_MESSAGE = "이미 가입된 소셜 계정입니다. 로그인해 주세요.";
    private static final long NO_USER_ID = -1L;

    private final SocialSignupTickets tickets;
    private final SocialUsernameSuggester usernameSuggester;
    private final UsernameService usernameService;
    private final UserRepository userRepository;
    private final UserIdentityRepository userIdentityRepository;
    private final EmailVerificationService emailVerificationService;
    private final AuthService authService;
    private final RateLimiter rateLimiter;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    public SocialSignupService(
            SocialSignupTickets tickets,
            SocialUsernameSuggester usernameSuggester,
            UsernameService usernameService,
            UserRepository userRepository,
            UserIdentityRepository userIdentityRepository,
            EmailVerificationService emailVerificationService,
            AuthService authService,
            RateLimiter rateLimiter,
            TransactionTemplate transactionTemplate,
            Clock clock) {
        this.tickets = tickets;
        this.usernameSuggester = usernameSuggester;
        this.usernameService = usernameService;
        this.userRepository = userRepository;
        this.userIdentityRepository = userIdentityRepository;
        this.emailVerificationService = emailVerificationService;
        this.authService = authService;
        this.rateLimiter = rateLimiter;
        this.transactionTemplate = transactionTemplate;
        this.clock = clock;
    }

    public SocialPendingResponseDto pending(String rawTicket) {
        SignupTicket ticket = requireTicket(rawTicket);
        return new SocialPendingResponseDto(ticket.provider().registrationId(), ticket.email(),
                usernameSuggester.availableFrom(ticket.suggestedUsername()));
    }

    // 트랜잭션 안에서 유니크 위반을 잡으면 롤백 전용이 되므로 TransactionTemplate 바깥에서 변환
    public AuthResult complete(String rawTicket, SocialSignupRequestDto request, String clientIp, String userAgent) {
        rateLimiter.consume(RateLimitRule.SIGNUP_IP, clientIp);
        SignupTicket ticket = requireTicket(rawTicket);
        String username = request.getUsername();

        if (userIdentityRepository.findByProviderAndProviderUserId(ticket.provider(), ticket.providerUserId())
                .isPresent()) {
            throw new BusinessException(ErrorCode.CONFLICT, IDENTITY_TAKEN_MESSAGE);
        }
        usernameService.assertAvailable(username, NO_USER_ID);

        User user;
        try {
            user = transactionTemplate.execute(status -> create(ticket, username));
        } catch (DataIntegrityViolationException e) {
            throw conflictOf(ticket, username);
        }

        // 메일 준비에 실패해도 가입은 이미 끝났으므로 실패로 돌려주지 않음. 인증 메일 다시 보내기로 회복
        if (user.getEmail() != null && !user.isEmailVerified()) {
            try {
                emailVerificationService.sendForSignup(user.getId());
            } catch (RuntimeException e) {
                log.warn("소셜 가입 인증 메일 준비 실패: {}", e.getClass().getSimpleName());
            }
        }
        return authService.openSession(user, userAgent);
    }

    private User create(SignupTicket ticket, String username) {
        LocalDateTime now = LocalDateTime.now(clock);
        User user = User.socialSignup(username, ticket.provider());
        user.setTermsAgreedAt(now);
        applyEmail(user, ticket, now);
        userRepository.saveAndFlush(user);
        userIdentityRepository.saveAndFlush(new UserIdentity(user.getId(), ticket.provider(),
                ticket.providerUserId(), ticket.email(), now));
        return user;
    }

    // 제공자가 인증했다고 알려 준 주소만 인증된 상태로 저장. 이미 다른 계정이 인증한 주소면 인증 없이 저장하고 인증 단계에서 가림
    private void applyEmail(User user, SignupTicket ticket, LocalDateTime now) {
        if (ticket.email() == null) {
            return;
        }
        boolean takenByOther = userRepository.existsVerifiedEmailOfOther(ticket.email(), NO_USER_ID);
        if (ticket.emailVerified() && !takenByOther) {
            user.verifyEmail(ticket.email(), now);
        } else {
            user.changeUnverifiedEmail(ticket.email());
        }
    }

    // 동시 가입으로 유니크 제약에 걸린 경우 어느 쪽이 원인인지 다시 확인해 알맞은 문구로 돌려줌
    private BusinessException conflictOf(SignupTicket ticket, String username) {
        if (userIdentityRepository.findByProviderAndProviderUserId(ticket.provider(), ticket.providerUserId())
                .isPresent()) {
            return new BusinessException(ErrorCode.CONFLICT, IDENTITY_TAKEN_MESSAGE);
        }
        return new BusinessException(ErrorCode.CONFLICT, UserService.DUPLICATE_USERNAME_MESSAGE);
    }

    private SignupTicket requireTicket(String rawTicket) {
        return tickets.read(rawTicket)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, INVALID_TICKET_MESSAGE));
    }
}
