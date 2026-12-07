package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.exceptions.RateLimitExceededException;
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
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Optional;

@Service
public class EmailVerificationService {

    static final String ALREADY_VERIFIED_MESSAGE = "이미 인증된 이메일입니다.";
    static final String NO_EMAIL_MESSAGE = "등록된 이메일이 없습니다.";
    static final String SAME_EMAIL_MESSAGE = "현재 사용 중인 이메일입니다.";
    static final String EMAIL_TAKEN_MESSAGE = "이미 다른 계정에서 인증한 이메일입니다.";

    private final UserRepository userRepository;
    private final EmailTokenService emailTokenService;
    private final AuthMailComposer mailComposer;
    private final ApplicationEventPublisher eventPublisher;
    private final RateLimiter rateLimiter;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    public EmailVerificationService(
            UserRepository userRepository,
            EmailTokenService emailTokenService,
            AuthMailComposer mailComposer,
            ApplicationEventPublisher eventPublisher,
            RateLimiter rateLimiter,
            PasswordEncoder passwordEncoder,
            Clock clock) {
        this.userRepository = userRepository;
        this.emailTokenService = emailTokenService;
        this.mailComposer = mailComposer;
        this.eventPublisher = eventPublisher;
        this.rateLimiter = rateLimiter;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    // 가입 직후 인증 메일. 같은 주소로 가입이 몰려도 가입 자체는 성공시키고 메일만 생략
    @Transactional
    public void sendForSignup(Long userId) {
        User user = findActiveUser(userId);
        if (user.getEmail() == null || user.isEmailVerified()) {
            return;
        }
        try {
            rateLimiter.consume(RateLimitRule.MAIL_TARGET, user.getEmail());
        } catch (RateLimitExceededException e) {
            return;
        }
        issueAndPublish(user, user.getEmail());
    }

    // 변경 대기 중인 주소가 있으면 그 주소로, 없으면 미인증 현재 주소로 다시 보냄
    @Transactional
    public void resend(Long userId, String clientIp) {
        User user = findActiveUser(userId);
        String target = pendingAddress(user).orElseThrow(() -> user.getEmail() == null
                ? new BusinessException(ErrorCode.BAD_REQUEST, NO_EMAIL_MESSAGE)
                : new BusinessException(ErrorCode.CONFLICT, ALREADY_VERIFIED_MESSAGE));
        rateLimiter.consume(RateLimitRule.MAIL_IP, clientIp);
        rateLimiter.consume(RateLimitRule.MAIL_TARGET, target);
        issueAndPublish(user, target);
    }

    // 인증된 주소는 새 주소가 인증되기 전까지 유지. 미인증 주소는 바로 교체
    @Transactional
    public void changeEmail(Long userId, String rawEmail, String currentPassword, String clientIp) {
        String email = EmailAddresses.normalize(rawEmail);
        User user = findActiveUser(userId);
        // 비밀번호 대입 시도도 이 한도에 걸리도록 비밀번호 확인보다 먼저 횟수 제한
        rateLimiter.consume(RateLimitRule.MAIL_IP, clientIp);
        confirmPassword(user, currentPassword);
        if (user.isEmailVerified() && email.equals(user.getEmail())) {
            throw new BusinessException(ErrorCode.CONFLICT, SAME_EMAIL_MESSAGE);
        }
        rateLimiter.consume(RateLimitRule.MAIL_TARGET, email);

        if (!user.isEmailVerified()) {
            user.changeUnverifiedEmail(email);
            userRepository.save(user);
        }
        issueAndPublish(user, email);
    }

    // 다른 계정이 먼저 인증한 주소는 409. 이때 토큰 사용 처리도 함께 롤백되어 같은 링크로 재시도 가능
    @Transactional
    public void verify(String rawToken) {
        EmailToken token = emailTokenService.consume(rawToken, EmailTokenPurpose.VERIFY_EMAIL);
        User user = userRepository.findByIdForUpdate(token.getUserId())
                .filter(found -> !found.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.BAD_REQUEST, EmailTokenService.INVALID_LINK_MESSAGE));
        if (userRepository.existsVerifiedEmailOfOther(token.getEmail(), user.getId())) {
            throw emailTaken();
        }
        user.verifyEmail(token.getEmail(), LocalDateTime.now(clock));
        try {
            userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            // 동시에 같은 주소를 인증한 다른 계정이 유니크 인덱스를 먼저 차지한 경우
            throw emailTaken();
        }
    }

    private Optional<String> pendingAddress(User user) {
        Optional<String> pending = emailTokenService.findPendingVerification(user.getId()).map(EmailToken::getEmail);
        if (pending.isPresent()) {
            return pending;
        }
        return user.getEmail() != null && !user.isEmailVerified() ? Optional.of(user.getEmail()) : Optional.empty();
    }

    private void confirmPassword(User user, String currentPassword) {
        // 비밀번호가 없는 소셜 계정은 확인할 비밀번호가 없어 생략
        if (!user.hasPassword()) {
            return;
        }
        if (currentPassword == null || currentPassword.isEmpty()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "현재 비밀번호를 입력해주세요.");
        }
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "현재 비밀번호가 일치하지 않습니다.");
        }
    }

    private void issueAndPublish(User user, String email) {
        String raw = emailTokenService.issue(user.getId(), EmailTokenPurpose.VERIFY_EMAIL, email);
        eventPublisher.publishEvent(new MailRequestedEvent(mailComposer.verification(email, raw)));
    }

    private User findActiveUser(Long userId) {
        return userRepository.findById(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
    }

    private static BusinessException emailTaken() {
        return new BusinessException(ErrorCode.CONFLICT, EMAIL_TAKEN_MESSAGE);
    }
}
