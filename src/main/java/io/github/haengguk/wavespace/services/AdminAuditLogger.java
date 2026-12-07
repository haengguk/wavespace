package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.models.AdminAuditLog;
import io.github.haengguk.wavespace.models.AdminAuditTargetType;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AdminAuditLogRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Map;

// 관리 조치와 같은 트랜잭션에서만 기록. 조치가 롤백되면 기록도 남지 않음
@Component
public class AdminAuditLogger {

    private final AdminAuditLogRepository repository;
    private final Clock clock;

    public AdminAuditLogger(AdminAuditLogRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public AdminAuditLog record(User admin, AdminAuditAction action, AdminAuditTargetType targetType, Long targetId,
            Long subjectUserId, String note, Map<String, Object> details) {
        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.MICROS);
        return repository.save(new AdminAuditLog(admin.getId(), action, targetType, targetId, subjectUserId,
                note, details, now));
    }
}
