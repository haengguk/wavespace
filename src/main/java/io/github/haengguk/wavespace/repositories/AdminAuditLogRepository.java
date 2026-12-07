package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.models.AdminAuditLog;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLog, Long> {

    // 추가 전용이라 id 순서가 시간 순서. before는 커서, 조건은 null이면 거르지 않음
    @Query("""
            select a from AdminAuditLog a
            where (:action is null or a.action = :action)
              and (:adminId is null or a.adminId = :adminId)
              and (:subjectUserId is null or a.subjectUserId = :subjectUserId)
              and (:before is null or a.id < :before)
            order by a.id desc
            """)
    List<AdminAuditLog> findPage(@Param("action") AdminAuditAction action, @Param("adminId") Long adminId,
            @Param("subjectUserId") Long subjectUserId, @Param("before") Long before, Pageable pageable);

    @Query("select distinct a.adminId from AdminAuditLog a")
    List<Long> findDistinctAdminIds();
}
