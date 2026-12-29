package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto.Hidden;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto.RatingPoint;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto.ReviewFlow;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

// 관리자 콘텐츠 탭 집계. 별점은 rating_half(1~10)를 2로 나눠 0.5~5로
@Repository
public class AdminContentStatsRepository {

    public record RatingAverage(Double average, long rated) {
    }

    public record ListVisibility(long publicLists, long lists) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public AdminContentStatsRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // start·end가 null이면 서비스 전체
    public RatingAverage ratingAverage(LocalDateTime start, LocalDateTime end) {
        String where = start == null ? "" : " AND created_at >= :start AND created_at < :end";
        return jdbc.queryForObject("""
                SELECT CAST(AVG(rating_half) / 2.0 AS DOUBLE PRECISION) AS average, COUNT(*) AS rated FROM reviews
                WHERE deleted_at IS NULL AND rating_half IS NOT NULL""" + where,
                range(start, end), (rs, row) -> new RatingAverage(round2(rs.getObject("average", Double.class)),
                        rs.getLong("rated")));
    }

    // 버킷 시작 날짜별 평균과 별점 수. 별점이 없는 버킷은 빠짐
    public Map<LocalDate, RatingPoint> ratingByBucket(LocalDateTime start, LocalDateTime end, boolean weekly) {
        Map<LocalDate, RatingPoint> points = new HashMap<>();
        jdbc.query("""
                SELECT CAST(date_trunc(CAST(:unit AS text), created_at) AS DATE) AS bucket,
                       AVG(rating_half) / 2.0 AS average, COUNT(*) AS rated
                FROM reviews
                WHERE deleted_at IS NULL AND rating_half IS NOT NULL AND created_at >= :start AND created_at < :end
                GROUP BY 1
                """, range(start, end).addValue("unit", weekly ? "week" : "day"), rs -> {
            LocalDate bucket = rs.getObject("bucket", LocalDate.class);
            points.put(bucket, new RatingPoint(bucket, round2(rs.getDouble("average")), rs.getLong("rated")));
        });
        return points;
    }

    // 좋아요 시각은 V36부터라 그 전 좋아요는 빠짐
    public long countReviewLikes(LocalDateTime start, LocalDateTime end) {
        Long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM review_likes WHERE created_at >= :start AND created_at < :end",
                range(start, end), Long.class);
        return count == null ? 0 : count;
    }

    public Map<LocalDate, Long> countReviewLikesByBucket(LocalDateTime start, LocalDateTime end, boolean weekly) {
        Map<LocalDate, Long> counts = new HashMap<>();
        jdbc.query("""
                SELECT CAST(date_trunc(CAST(:unit AS text), created_at) AS DATE) AS bucket, COUNT(*) AS n
                FROM review_likes WHERE created_at >= :start AND created_at < :end GROUP BY 1
                """, range(start, end).addValue("unit", weekly ? "week" : "day"),
                rs -> {
                    counts.put(rs.getObject("bucket", LocalDate.class), rs.getLong("n"));
                });
        return counts;
    }

    public ListVisibility listVisibility() {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FILTER (WHERE NOT is_private) AS public_lists, COUNT(*) AS lists
                FROM lists WHERE deleted_at IS NULL
                """, new MapSqlParameterSource(),
                (rs, row) -> new ListVisibility(rs.getLong("public_lists"), rs.getLong("lists")));
    }

    // 숨긴 대상은 처리 시각 기준. 새로 쓴 수는 지금 지워진 것도 포함(숨긴 것도 지워진 것이라 분모에서 빠지지 않게)
    public Hidden hidden(LocalDateTime start, LocalDateTime end) {
        return jdbc.queryForObject("""
                SELECT
                    (SELECT COUNT(*) FROM (
                        SELECT target_type, target_id FROM reports
                        WHERE action = 'HIDE' AND handled_at >= :start AND handled_at < :end
                        UNION
                        SELECT target_type, target_id FROM admin_audit_logs
                        WHERE action = 'CONTENT_HIDE' AND created_at >= :start AND created_at < :end) h)
                        AS hidden,
                    (SELECT COUNT(*) FROM (
                        SELECT created_at FROM reviews
                        UNION ALL SELECT created_at FROM posts
                        UNION ALL SELECT created_at FROM post_comments
                        UNION ALL SELECT created_at FROM review_comments
                        UNION ALL SELECT created_at FROM lists
                        UNION ALL SELECT created_at FROM list_comments) c
                     WHERE c.created_at >= :start AND c.created_at < :end) AS created
                """, range(start, end), (rs, row) -> new Hidden(rs.getLong("hidden"), rs.getLong("created")));
    }

    // 숨김도 리뷰를 지우므로(deleted_at) 지운 리뷰 중 신고 처리로 숨겼거나 관리자가 바로 숨긴 것을 숨김으로 나눔
    public ReviewFlow reviewFlow(LocalDateTime start, LocalDateTime end) {
        return jdbc.queryForObject("""
                SELECT
                    COUNT(*) FILTER (WHERE r.created_at < :start AND (r.deleted_at IS NULL OR r.deleted_at >= :start))
                        AS start_live,
                    COUNT(*) FILTER (WHERE r.created_at >= :start AND r.created_at < :end) AS created,
                    COUNT(*) FILTER (WHERE r.deleted_at >= :start AND r.deleted_at < :end AND h.target_id IS NULL)
                        AS deleted,
                    COUNT(*) FILTER (WHERE r.deleted_at >= :start AND r.deleted_at < :end AND h.target_id IS NOT NULL)
                        AS hidden,
                    COUNT(*) FILTER (WHERE r.created_at < :end AND (r.deleted_at IS NULL OR r.deleted_at >= :end))
                        AS end_live
                FROM reviews r
                LEFT JOIN (SELECT target_id FROM reports WHERE target_type = 'REVIEW' AND action = 'HIDE'
                           UNION
                           SELECT target_id FROM admin_audit_logs
                           WHERE target_type = 'REVIEW' AND action = 'CONTENT_HIDE') h
                       ON h.target_id = r.id
                """, range(start, end), (rs, row) -> new ReviewFlow(rs.getLong("start_live"), rs.getLong("created"),
                rs.getLong("deleted"), rs.getLong("hidden"), rs.getLong("end_live")));
    }

    private static Double round2(Double value) {
        return value == null ? null : Math.round(value * 100) / 100.0;
    }

    private static MapSqlParameterSource range(LocalDateTime start, LocalDateTime end) {
        return new MapSqlParameterSource().addValue("start", start).addValue("end", end);
    }
}
