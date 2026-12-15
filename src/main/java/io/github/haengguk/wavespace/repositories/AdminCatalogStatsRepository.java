package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.AdminStatsCatalogResponseDto.Concerts;
import io.github.haengguk.wavespace.dto.AdminStatsCatalogResponseDto.Statuses;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

// 관리자 카탈로그 탭 집계. 곡에는 들어온 시각이 없어 추가 흐름은 앨범으로만 봄
@Repository
public class AdminCatalogStatsRepository {

    // 요청 값은 넣지 않고 코드 상수 테이블 이름만 끼워 넣음
    private static final String STATUSES = """
            SELECT COUNT(*) FILTER (WHERE catalog_status = 'ACTIVE') AS active,
                   COUNT(*) FILTER (WHERE catalog_status = 'UNAVAILABLE') AS unavailable,
                   COUNT(*) FILTER (WHERE catalog_status = 'REMOVED') AS removed
            FROM %s
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public AdminCatalogStatsRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Statuses songStatuses() {
        return statuses("songs");
    }

    public Statuses albumStatuses() {
        return statuses("albums");
    }

    public long countAlbumsAdded(LocalDateTime start, LocalDateTime end) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM albums WHERE created_at >= :start AND created_at < :end",
                range(start, end), Long.class);
        return count == null ? 0 : count;
    }

    public Map<LocalDate, Long> countAlbumsAddedByBucket(LocalDateTime start, LocalDateTime end, boolean weekly) {
        Map<LocalDate, Long> counts = new HashMap<>();
        jdbc.query("""
                SELECT CAST(date_trunc(CAST(:unit AS text), created_at) AS DATE) AS bucket, COUNT(*) AS n
                FROM albums WHERE created_at >= :start AND created_at < :end GROUP BY 1
                """, range(start, end).addValue("unit", weekly ? "week" : "day"),
                rs -> {
                    counts.put(rs.getObject("bucket", LocalDate.class), rs.getLong("n"));
                });
        return counts;
    }

    // 아티스트 연결은 상세(출연진)를 받아야 시작하므로 앞 단계를 지난 공연만 셈
    public Concerts concerts() {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS active,
                       COUNT(*) FILTER (WHERE detailed) AS detailed,
                       COUNT(*) FILTER (WHERE detailed AND confirmed) AS linked,
                       COUNT(*) FILTER (WHERE detailed AND NOT confirmed AND suggested) AS suggested_only
                FROM (SELECT c.detail_fetched_at IS NOT NULL AS detailed,
                             EXISTS (SELECT 1 FROM concert_artists a
                                     WHERE a.concert_id = c.id AND a.status = 'CONFIRMED') AS confirmed,
                             EXISTS (SELECT 1 FROM concert_artists a
                                     WHERE a.concert_id = c.id AND a.status = 'SUGGESTED') AS suggested
                      FROM concerts c WHERE c.catalog_status = 'ACTIVE') c
                """, new MapSqlParameterSource(), (rs, row) -> new Concerts(rs.getLong("active"),
                rs.getLong("detailed"), rs.getLong("linked"), rs.getLong("suggested_only")));
    }

    private Statuses statuses(String table) {
        return jdbc.queryForObject(STATUSES.formatted(table), new MapSqlParameterSource(),
                (rs, row) -> new Statuses(rs.getLong("active"), rs.getLong("unavailable"), rs.getLong("removed")));
    }

    private static MapSqlParameterSource range(LocalDateTime start, LocalDateTime end) {
        return new MapSqlParameterSource().addValue("start", start).addValue("end", end);
    }
}
