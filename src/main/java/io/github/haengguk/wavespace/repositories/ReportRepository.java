package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.Report;
import io.github.haengguk.wavespace.models.ReportAction;
import io.github.haengguk.wavespace.models.ReportStatus;
import io.github.haengguk.wavespace.models.ReportTargetType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface ReportRepository extends JpaRepository<Report, Long> {

    boolean existsByReporterIdAndTargetTypeAndTargetId(Long reporterId, ReportTargetType targetType, Long targetId);

    // 접수 신고를 대상별로 묶어 가장 오래된 신고 순
    @Query("""
            select new io.github.haengguk.wavespace.repositories.ReportGroupKey(r.targetType, r.targetId, min(r.createdAt))
            from Report r
            where r.status = :status
            group by r.targetType, r.targetId
            order by min(r.createdAt), r.targetType, r.targetId
            """)
    List<ReportGroupKey> findGroupsByStatus(@Param("status") ReportStatus status, Pageable pageable);

    // 묶음 수 세기. JPQL은 FROM 절 하위 쿼리 지원이 제한적이라 네이티브 쿼리 사용
    @Query(value = """
            SELECT COUNT(*) FROM (
                SELECT 1 FROM reports WHERE status = 'RECEIVED' GROUP BY target_type, target_id
            ) pending
            """, nativeQuery = true)
    long countReceivedGroups();

    // 한 번의 처리는 같은 handled_at을 공유하므로 (대상, 처리 시각)이 처리 묶음
    @Query("""
            select new io.github.haengguk.wavespace.repositories.ReportGroupKey(r.targetType, r.targetId, r.handledAt)
            from Report r
            where r.handledAt is not null
            group by r.targetType, r.targetId, r.handledAt
            order by r.handledAt desc, r.targetType, r.targetId
            """)
    List<ReportGroupKey> findHandledGroups(Pageable pageable);

    @Query(value = """
            SELECT COUNT(*) FROM (
                SELECT 1 FROM reports WHERE handled_at IS NOT NULL GROUP BY target_type, target_id, handled_at
            ) handled
            """, nativeQuery = true)
    long countHandledGroups();

    // 묶음 상세를 한 번에 읽고 정확한 묶음 키는 호출하는 쪽에서 다시 거름
    @Query("""
            select r from Report r
            where r.status = :status and r.targetType in :types and r.targetId in :targetIds
            order by r.createdAt, r.id
            """)
    List<Report> findByStatusAndTargets(@Param("status") ReportStatus status,
            @Param("types") Collection<ReportTargetType> types, @Param("targetIds") Collection<Long> targetIds);

    @Query("""
            select r from Report r
            where r.handledAt in :handledAts and r.targetId in :targetIds
            order by r.createdAt, r.id
            """)
    List<Report> findHandledByTargets(@Param("handledAts") Collection<LocalDateTime> handledAts,
            @Param("targetIds") Collection<Long> targetIds);

    // 대상 하나의 접수 신고 일괄 처리. 동시에 같은 대상을 처리하면 늦은 쪽은 0행이 되어 중복 처리 방지
    @Modifying(flushAutomatically = true)
    @Query("""
            update Report r
            set r.status = :status, r.action = :action, r.handledBy = :handledBy,
                r.handledAt = :handledAt, r.adminNote = :note
            where r.targetType = :targetType and r.targetId = :targetId and r.status = :received
            """)
    int handleReceived(@Param("targetType") ReportTargetType targetType, @Param("targetId") Long targetId,
            @Param("received") ReportStatus received, @Param("status") ReportStatus status,
            @Param("action") ReportAction action, @Param("handledBy") Long handledBy,
            @Param("handledAt") LocalDateTime handledAt, @Param("note") String note);
}
