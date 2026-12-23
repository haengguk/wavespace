package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.RefreshToken;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.RefreshTokenRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.security.AccountSuspensions;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;

@Service
public class RefreshTokenService {

    public static final String INVALID_SESSION_MESSAGE = "세션이 만료되었습니다. 다시 로그인해주세요.";

    // 여러 탭이 같은 토큰으로 동시에 갱신하는 경우를 탈취와 구분하는 기준
    static final Duration REUSE_GRACE = Duration.ofSeconds(30);
    // 회전·폐기된 행은 재사용 감지에 쓰이지 않을 만큼 지난 뒤 정리
    static final Duration STALE_RETENTION = Duration.ofDays(7);
    private static final int TOKEN_BYTES = 32;

    private final RefreshTokenRepository refreshTokenRepository;
    private final UserRepository userRepository;
    private final VisitRecorder visitRecorder;
    private final Clock clock;
    private final Duration refreshTtl;
    private final Duration adminRefreshTtl;
    private final SecureRandom secureRandom = new SecureRandom();

    public RefreshTokenService(
            RefreshTokenRepository refreshTokenRepository,
            UserRepository userRepository,
            VisitRecorder visitRecorder,
            Clock clock,
            @Value("${app.auth.refresh-ttl:30d}") Duration refreshTtl,
            @Value("${app.auth.admin-refresh-ttl:1d}") Duration adminRefreshTtl) {
        this.refreshTokenRepository = refreshTokenRepository;
        this.userRepository = userRepository;
        this.visitRecorder = visitRecorder;
        this.clock = clock;
        this.refreshTtl = refreshTtl;
        this.adminRefreshTtl = adminRefreshTtl;
    }

    // 로그인마다 새 family 시작. 세션이 생기는 시점이라 그날 방문으로 기록
    @Transactional
    public String issue(Long userId, String userAgent) {
        boolean admin = userRepository.findById(userId).map(User::isAdmin).orElse(false);
        String raw = save(userId, admin, UUID.randomUUID(), userAgent, LocalDateTime.now(clock));
        visitRecorder.record(userId);
        return raw;
    }

    // 재사용 감지로 family를 폐기한 뒤 401을 던지므로 예외에도 롤백하지 않음
    @Transactional(noRollbackFor = BusinessException.class)
    public Rotation rotate(String rawToken, String userAgent) {
        LocalDateTime now = LocalDateTime.now(clock);
        RefreshToken token = refreshTokenRepository.findByTokenHashForUpdate(hash(rawToken))
                .orElseThrow(RefreshTokenService::invalidSession);
        if (token.isRevoked() || token.isExpired(now)) {
            throw invalidSession();
        }

        User user = userRepository.findById(token.getUserId())
                .filter(found -> !found.isWithdrawn())
                .orElse(null);
        if (user == null) {
            refreshTokenRepository.revokeFamily(token.getFamilyId(), now);
            throw invalidSession();
        }
        // 정지할 때 전체 폐기하지만, DB에서 직접 정지한 경우를 위해 갱신 시점에도 확인
        if (user.isSuspendedAt(now)) {
            refreshTokenRepository.revokeFamily(token.getFamilyId(), now);
            throw AccountSuspensions.exception(user);
        }

        if (token.isRotated()) {
            if (Duration.between(token.getRotatedAt(), now).compareTo(REUSE_GRACE) <= 0) {
                // 이미 다른 응답이 새 쿠키를 심었으므로 액세스 토큰만 발급
                visitRecorder.record(user.getId());
                return new Rotation(user, null);
            }
            refreshTokenRepository.revokeFamily(token.getFamilyId(), now);
            throw invalidSession();
        }

        token.markRotated(now);
        String next = save(user.getId(), user.isAdmin(), token.getFamilyId(), userAgent, now);
        visitRecorder.record(user.getId());
        return new Rotation(user, next);
    }

    @Transactional
    public void revokeFamilyOf(String rawToken) {
        refreshTokenRepository.findByTokenHash(hash(rawToken)).ifPresent(token ->
                refreshTokenRepository.revokeFamily(token.getFamilyId(), LocalDateTime.now(clock)));
    }

    // 비밀번호 변경·탈퇴·이용 정지·"모든 기기에서 로그아웃"이 호출하는 전체 폐기
    @Transactional
    public void revokeAll(Long userId) {
        refreshTokenRepository.revokeAllByUserId(userId, LocalDateTime.now(clock));
    }

    @Transactional
    public int purgeStale() {
        LocalDateTime now = LocalDateTime.now(clock);
        return refreshTokenRepository.deleteStale(now, now.minus(STALE_RETENTION));
    }

    // 관리자는 접속하지 않는 동안 세션이 짧게 끝남. 쿠키 수명이 남아도 서버에서 만료로 거절
    private String save(Long userId, boolean admin, UUID familyId, String userAgent, LocalDateTime now) {
        String raw = newRawToken();
        refreshTokenRepository.save(new RefreshToken(userId, familyId, hash(raw), now,
                admin ? adminRefreshTtl : refreshTtl, userAgent));
        return raw;
    }

    private String newRawToken() {
        byte[] bytes = new byte[TOKEN_BYTES];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String hash(String rawToken) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256을 사용할 수 없습니다.", e);
        }
    }

    private static BusinessException invalidSession() {
        return new BusinessException(ErrorCode.UNAUTHORIZED, INVALID_SESSION_MESSAGE);
    }

    // newToken이 null이면 유예 구간의 중복 갱신이라 쿠키를 건드리지 않음
    public record Rotation(User user, String newToken) {
    }
}
