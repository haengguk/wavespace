package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.mail.AuthMailComposer;
import io.github.haengguk.wavespace.mail.MailRequestedEvent;
import io.github.haengguk.wavespace.models.EmailToken;
import io.github.haengguk.wavespace.models.EmailTokenPurpose;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import io.github.haengguk.wavespace.validation.EmailAddresses;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PasswordResetService {

    private final UserRepository userRepository;
    private final EmailTokenService emailTokenService;
    private final RefreshTokenService refreshTokenService;
    private final AuthMailComposer mailComposer;
    private final ApplicationEventPublisher eventPublisher;
    private final RateLimiter rateLimiter;
    private final PasswordEncoder passwordEncoder;

    public PasswordResetService(
            UserRepository userRepository,
            EmailTokenService emailTokenService,
            RefreshTokenService refreshTokenService,
            AuthMailComposer mailComposer,
            ApplicationEventPublisher eventPublisher,
            RateLimiter rateLimiter,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.emailTokenService = emailTokenService;
        this.refreshTokenService = refreshTokenService;
        this.mailComposer = mailComposer;
        this.eventPublisher = eventPublisher;
        this.rateLimiter = rateLimiter;
        this.passwordEncoder = passwordEncoder;
    }

    // 계정이 있든 없든 같은 결과. 횟수 제한도 입력 주소 기준이라 존재 여부와 무관하게 적용.
    // 관리자는 메일함이 뚫려도 권한이 넘어가지 않도록 메일을 보내지 않고 서버의 명령으로만 재설정
    @Transactional
    public void request(String rawEmail, String clientIp) {
        String email = EmailAddresses.normalize(rawEmail);
        rateLimiter.consume(RateLimitRule.MAIL_IP, clientIp);
        rateLimiter.consume(RateLimitRule.MAIL_TARGET, email);

        userRepository.findActiveByVerifiedEmail(email).filter(user -> !user.isAdmin()).ifPresent(user -> {
            String raw = emailTokenService.issue(user.getId(), EmailTokenPurpose.RESET_PASSWORD, email);
            eventPublisher.publishEvent(new MailRequestedEvent(mailComposer.passwordReset(email, user.getLoginId(), raw)));
        });
    }

    @Transactional
    public void confirm(String rawToken, String newPassword) {
        EmailToken token = emailTokenService.consume(rawToken, EmailTokenPurpose.RESET_PASSWORD);
        User user = userRepository.findByIdForUpdate(token.getUserId())
                .filter(found -> !found.isWithdrawn() && !found.isAdmin())
                .orElseThrow(PasswordResetService::invalidLink);
        // 링크를 보낸 뒤 이메일이 바뀌었으면 옛 주소의 메일함으로는 재설정할 수 없음
        if (!user.isEmailVerified() || !token.getEmail().equals(user.getEmail())) {
            throw invalidLink();
        }
        user.setPassword(passwordEncoder.encode(newPassword));
        emailTokenService.invalidateUnused(user.getId(), EmailTokenPurpose.RESET_PASSWORD);
        // 비밀번호를 잃은 이유가 유출일 수 있으므로 모든 기기의 세션 폐기
        refreshTokenService.revokeAll(user.getId());
    }

    private static BusinessException invalidLink() {
        return new BusinessException(ErrorCode.BAD_REQUEST, EmailTokenService.INVALID_LINK_MESSAGE);
    }
}
