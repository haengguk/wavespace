package io.github.haengguk.wavespace.repositories;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

// 관리 기록 요약 집계
@Repository
public class AdminAuditStatsRepository {

    public record Totals(long total, long suspensions, long sessionRevokes) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public AdminAuditStatsRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Totals totals(LocalDateTime start, LocalDateTime end) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS total,
                       COUNT(*) FILTER (WHERE action = 'USER_SUSPEND') AS suspensions,
                       COUNT(*) FILTER (WHERE action = 'USER_SESSIONS_REVOKE') AS session_revokes
                FROM admin_audit_logs WHERE created_at >= :start AND created_at < :end
                """, range(start, end), (rs, row) -> new Totals(rs.getLong("total"), rs.getLong("suspensions"),
                rs.getLong("session_revokes")));
    }

    // 조치 종류 → 버킷 시작 날짜 → 수. 0인 칸은 빠짐
    public Map<String, Map<LocalDate, Long>> countByActionBucket(LocalDateTime start, LocalDateTime end,
            boolean weekly) {
        Map<String, Map<LocalDate, Long>> counts = new HashMap<>();
        jdbc.query("""
                SELECT action, CAST(date_trunc(CAST(:unit AS text), created_at) AS DATE) AS bucket, COUNT(*) AS n
                FROM admin_audit_logs WHERE created_at >= :start AND created_at < :end GROUP BY 1, 2
                """, range(start, end).addValue("unit", weekly ? "week" : "day"), rs -> {
            counts.computeIfAbsent(rs.getString("action"), action -> new HashMap<>())
                    .put(rs.getObject("bucket", LocalDate.class), rs.getLong("n"));
        });
        return counts;
    }

    private static MapSqlParameterSource range(LocalDateTime start, LocalDateTime end) {
        return new MapSqlParameterSource().addValue("start", start).addValue("end", end);
    }
}
