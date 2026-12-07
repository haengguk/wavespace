package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.SuspensionRequestDto;
import io.github.haengguk.wavespace.dto.SuspensionResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.models.AdminAuditTargetType;
import io.github.haengguk.wavespace.models.ReportTargetType;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

@Service
public class UserSuspensionService {

    private static final Set<Integer> ALLOWED_DAYS = Set.of(7, 30);

    private final UserRepository userRepository;
    private final RefreshTokenService refreshTokenService;
    private final AdminGuard adminGuard;
    private final AdminAuditLogger auditLogger;
    private final Clock clock;

    public UserSuspensionService(
            UserRepository userRepository,
            RefreshTokenService refreshTokenService,
            AdminGuard adminGuard,
            AdminAuditLogger auditLogger,
            Clock clock) {
        this.userRepository = userRepository;
        this.refreshTokenService = refreshTokenService;
        this.adminGuard = adminGuard;
        this.auditLogger = auditLogger;
        this.clock = clock;
    }

    @Transactional
    public SuspensionResponseDto suspend(Long adminId, Long userId, SuspensionRequestDto request) {
        User admin = adminGuard.requireAdmin(adminId);
        User target = suspendBy(admin, userId, request, null);
        return new SuspensionResponseDto(target.getId(), target.getSuspendedUntil(), target.getSuspensionReason());
    }

    // 신고 처리와 같은 트랜잭션에서도 호출. 관리자 확인은 호출한 쪽에서 끝낸 상태. viaReport는 신고 처리에서 온 경우만
    @Transactional
    public User suspendBy(User admin, Long userId, SuspensionRequestDto request, ViaReport viaReport) {
        LocalDateTime until = untilOf(request.days());
        User target = userRepository.findByIdForUpdate(userId)
                .filter(user -> !user.isWithdrawn())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        if (target.getId().equals(admin.getId())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "자기 자신은 정지할 수 없습니다.");
        }
        if (target.isAdmin()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "관리자 계정은 정지할 수 없습니다.");
        }

        String reason = request.reason().strip();
        target.suspend(until, reason);
        // 남은 리프레시 토큰으로 새 액세스 토큰을 받지 못하도록 전체 폐기. 액세스 토큰은 필터가 정지 여부로 거름
        refreshTokenService.revokeAll(target.getId());

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("days", request.days());
        details.put("until", until.toString());
        if (viaReport != null) {
            details.put("viaReport", Map.of("type", viaReport.type().name(), "id", viaReport.id()));
        }
        auditLogger.record(admin, AdminAuditAction.USER_SUSPEND, AdminAuditTargetType.USER, target.getId(),
                target.getId(), reason, details);
        return target;
    }

    // 해제는 기한·사유를 지우므로 지우기 전 값을 관리 기록에 보존. 정지 기록이 없던 회원은 바뀐 것이 없어 기록하지 않음
    @Transactional
    public void lift(Long adminId, Long userId) {
        User admin = adminGuard.requireAdmin(adminId);
        User target = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "사용자를 찾을 수 없습니다."));
        LocalDateTime previousUntil = target.getSuspendedUntil();
        String previousReason = target.getSuspensionReason();
        target.liftSuspension();
        if (previousUntil == null) {
            return;
        }

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("previousUntil", previousUntil.toString());
        details.put("previousReason", previousReason);
        auditLogger.record(admin, AdminAuditAction.USER_SUSPENSION_LIFT, AdminAuditTargetType.USER, target.getId(),
                target.getId(), null, details);
    }

    private LocalDateTime untilOf(Integer days) {
        if (days == null) {
            return User.INDEFINITE_SUSPENSION;
        }
        if (!ALLOWED_DAYS.contains(days)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "정지 기간은 7일, 30일, 무기한 중에서 선택해주세요.");
        }
        // 컬럼 정밀도(마이크로초)에 맞춰 응답 값과 저장 값을 같게 유지
        return LocalDateTime.now(clock).plusDays(days).truncatedTo(ChronoUnit.MICROS);
    }

    // 신고 처리 중에 함께 정지한 경우의 신고 대상
    public record ViaReport(ReportTargetType type, Long id) {
    }
}
