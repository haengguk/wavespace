package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.EmailToken;
import io.github.haengguk.wavespace.models.EmailTokenPurpose;
import io.github.haengguk.wavespace.repositories.EmailTokenRepository;
import io.github.haengguk.wavespace.security.OpaqueTokens;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Optional;

@Service
public class EmailTokenService {

    // 만료·사용됨·없음을 구분하지 않고 같은 응답
    public static final String INVALID_LINK_MESSAGE = "유효하지 않거나 만료된 링크입니다.";

    // 만료된 행은 이 기간이 지난 뒤 정리
    static final Duration EXPIRED_RETENTION = Duration.ofDays(1);

    private final EmailTokenRepository emailTokenRepository;
    private final Clock clock;

    public EmailTokenService(EmailTokenRepository emailTokenRepository, Clock clock) {
        this.emailTokenRepository = emailTokenRepository;
        this.clock = clock;
    }

    // 같은 목적의 이전 미사용 토큰은 무효 처리. 반환값은 메일 링크에 넣을 원문(DB에는 해시만 저장)
    @Transactional
    public String issue(Long userId, EmailTokenPurpose purpose, String email) {
        LocalDateTime now = LocalDateTime.now(clock);
        emailTokenRepository.invalidateUnused(userId, purpose, now);
        String raw = OpaqueTokens.newRawToken();
        emailTokenRepository.save(new EmailToken(userId, purpose, OpaqueTokens.sha256Hex(raw), email, now));
        return raw;
    }

    // 호출한 트랜잭션이 롤백되면 사용 처리도 함께 되돌려짐
    @Transactional
    public EmailToken consume(String rawToken, EmailTokenPurpose purpose) {
        if (rawToken == null || rawToken.isBlank()) {
            throw invalidLink();
        }
        LocalDateTime now = LocalDateTime.now(clock);
        EmailToken token = emailTokenRepository.findByTokenHashForUpdate(OpaqueTokens.sha256Hex(rawToken.trim()))
                .filter(found -> found.getPurpose() == purpose)
                .orElseThrow(EmailTokenService::invalidLink);
        if (token.isUsed() || token.isExpired(now)) {
            throw invalidLink();
        }
        token.markUsed(now);
        return token;
    }

    @Transactional
    public void invalidateUnused(Long userId, EmailTokenPurpose purpose) {
        emailTokenRepository.invalidateUnused(userId, purpose, LocalDateTime.now(clock));
    }

    @Transactional(readOnly = true)
    public Optional<EmailToken> findPendingVerification(Long userId) {
        return emailTokenRepository.findFirstByUserIdAndPurposeAndUsedAtIsNullOrderByIdDesc(
                userId, EmailTokenPurpose.VERIFY_EMAIL);
    }

    // 탈퇴 시 호출
    @Transactional
    public void deleteAllOf(Long userId) {
        emailTokenRepository.deleteAllByUserId(userId);
    }

    @Transactional
    public int purgeStale() {
        return emailTokenRepository.deleteExpiredBefore(LocalDateTime.now(clock).minus(EXPIRED_RETENTION));
    }

    private static BusinessException invalidLink() {
        return new BusinessException(ErrorCode.BAD_REQUEST, INVALID_LINK_MESSAGE);
    }
}
