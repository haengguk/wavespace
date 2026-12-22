package io.github.haengguk.wavespace.repositories;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

// 관리자 통계. 저장된 원본을 그때그때 모으는 읽기 전용 쿼리 모음
@Repository
public class AdminStatsRepository {

    // 원본별 "생성 시각 at" 한 열짜리 하위 쿼리. 삭제된 콘텐츠는 빼서 숨긴 스팸이 활동으로 잡히지 않음.
    // 요청 값은 넣지 않고 코드 상수만 끼워 넣음
    public enum Source {
        SIGNUPS("SELECT created_at AS at FROM users"),
        REVIEWS("SELECT created_at AS at FROM reviews WHERE deleted_at IS NULL"),
        POSTS("SELECT created_at AS at FROM posts WHERE deleted_at IS NULL"),
        COMMENTS("SELECT created_at AS at FROM post_comments WHERE deleted_at IS NULL"
                + " UNION ALL SELECT created_at FROM review_comments WHERE deleted_at IS NULL"
                + " UNION ALL SELECT created_at FROM list_comments WHERE deleted_at IS NULL"),
        LISTS("SELECT created_at AS at FROM lists WHERE deleted_at IS NULL"),
        LISTENS("SELECT created_at AS at FROM listens"),
        FOLLOWS("SELECT created_at AS at FROM follows");

        private final String relation;

        Source(String relation) {
            this.relation = relation;
        }
    }

    // 기간 안 평가·리뷰·글·댓글을 회원별로 한 줄씩 펼친 것
    private static final String ACTIVITY_ROWS = """
            SELECT user_id FROM reviews WHERE deleted_at IS NULL AND created_at >= :start AND created_at < :end
            UNION ALL SELECT user_id FROM posts WHERE deleted_at IS NULL AND created_at >= :start AND created_at < :end
            UNION ALL SELECT user_id FROM post_comments
                WHERE deleted_at IS NULL AND created_at >= :start AND created_at < :end
            UNION ALL SELECT user_id FROM review_comments
                WHERE deleted_at IS NULL AND created_at >= :start AND created_at < :end
            UNION ALL SELECT user_id FROM list_comments
                WHERE deleted_at IS NULL AND created_at >= :start AND created_at < :end
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public AdminStatsRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public long count(Source source, LocalDateTime start, LocalDateTime end) {
        return queryLong("SELECT COUNT(*) FROM (" + source.relation + ") s WHERE s.at >= :start AND s.at < :end",
                range(start, end));
    }

    // 버킷 시작 날짜별 개수. 0인 버킷은 빠지므로 채우기는 호출한 쪽에서
    public Map<LocalDate, Long> countByBucket(Source source, LocalDateTime start, LocalDateTime end, boolean weekly) {
        return bucketMap("SELECT CAST(date_trunc(CAST(:unit AS text), s.at) AS DATE) AS bucket, COUNT(*) AS n FROM ("
                + source.relation + ") s WHERE s.at >= :start AND s.at < :end GROUP BY 1",
                range(start, end).addValue("unit", weekly ? "week" : "day"));
    }

    public long countReviewsWithText(LocalDateTime start, LocalDateTime end) {
        return queryLong("""
                SELECT COUNT(*) FROM reviews
                WHERE deleted_at IS NULL AND created_at >= :start AND created_at < :end
                  AND comment IS NOT NULL AND btrim(comment) <> ''
                """, range(start, end));
    }

    public LocalDate firstVisitDate() {
        return jdbc.getJdbcOperations().queryForObject("SELECT MIN(visit_date) FROM user_daily_visits",
                LocalDate.class);
    }

    public long countVisitors(LocalDate from, LocalDate to) {
        return queryLong("SELECT COUNT(DISTINCT user_id) FROM user_daily_visits WHERE visit_date BETWEEN :from AND :to",
                dates(from, to));
    }

    // 날짜별 방문 회원 수의 합. 하루 평균은 이 값을 기록이 있는 날 수로 나눔
    public long countVisitRows(LocalDate from, LocalDate to) {
        return queryLong("SELECT COUNT(*) FROM user_daily_visits WHERE visit_date BETWEEN :from AND :to",
                dates(from, to));
    }

    // 주 단위도 일별 합이 아니라 그 주의 서로 다른 회원 수. date를 그대로 넘기면 timestamptz로 해석되어 timestamp로 고정
    public Map<LocalDate, Long> countVisitorsByBucket(LocalDate from, LocalDate to, boolean weekly) {
        return bucketMap("""
                SELECT CAST(date_trunc(CAST(:unit AS text), CAST(visit_date AS timestamp)) AS DATE) AS bucket,
                       COUNT(DISTINCT user_id) AS n
                FROM user_daily_visits WHERE visit_date BETWEEN :from AND :to GROUP BY 1
                """, dates(from, to).addValue("unit", weekly ? "week" : "day"));
    }

    public MemberCounts memberCounts(LocalDateTime now, LocalDateTime start, LocalDateTime end) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FILTER (WHERE deleted_at IS NULL) AS total,
                       COUNT(*) FILTER (WHERE deleted_at IS NULL AND suspended_until > :now) AS suspended,
                       COUNT(*) FILTER (WHERE deleted_at >= :start AND deleted_at < :end) AS withdrawn
                FROM users
                """, range(start, end).addValue("now", now),
                (rs, rowNum) -> new MemberCounts(rs.getLong("total"), rs.getLong("suspended"),
                        rs.getLong("withdrawn")));
    }

    public LocalDateTime oldestPendingReportAt() {
        Timestamp oldest = jdbc.getJdbcOperations().queryForObject(
                "SELECT MIN(created_at) FROM reports WHERE status = 'RECEIVED'", Timestamp.class);
        return oldest == null ? null : oldest.toLocalDateTime();
    }

    public long countReportsReceived(LocalDateTime start, LocalDateTime end) {
        return queryLong("SELECT COUNT(*) FROM reports WHERE created_at >= :start AND created_at < :end",
                range(start, end));
    }

    // 처리 한 번(대상·처리 시각 묶음)마다 그 대상의 첫 신고부터 처리까지 걸린 시간
    public HandlingTime reportHandlingTime(LocalDateTime start, LocalDateTime end) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS handled,
                       COUNT(*) FILTER (WHERE g.handled_at - g.first_at <= INTERVAL '24 hours') AS within_day,
                       percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (g.handled_at - g.first_at)))
                           AS median_seconds
                FROM (SELECT handled_at, MIN(created_at) AS first_at FROM reports
                      WHERE handled_at >= :start AND handled_at < :end
                      GROUP BY target_type, target_id, handled_at) g
                """, range(start, end), (rs, rowNum) -> {
            double median = rs.getDouble("median_seconds");
            Double medianSeconds = rs.wasNull() ? null : median;
            return new HandlingTime(rs.getLong("handled"), medianSeconds, rs.getLong("within_day"));
        });
    }

    // at 시각에 처리 대기였던 신고 건. 처리 시각이 없는 처리 완료 행은 대기로 보지 않음
    public long countPendingReportsAt(LocalDateTime at) {
        return queryLong("""
                SELECT COUNT(*) FROM reports
                WHERE created_at < :at AND (status = 'RECEIVED' OR handled_at >= :at)
                """, new MapSqlParameterSource("at", at));
    }

    // 기간 안에 처리한 신고 건. 숨김이 아닌 처리는 모두 기각
    public HandledReports countReportsHandled(LocalDateTime start, LocalDateTime end) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) FILTER (WHERE action = 'HIDE') AS hidden,
                       COUNT(*) FILTER (WHERE action IS DISTINCT FROM 'HIDE') AS dismissed
                FROM reports WHERE handled_at >= :start AND handled_at < :end
                """, range(start, end), (rs, rowNum) -> new HandledReports(rs.getLong("hidden"),
                rs.getLong("dismissed")));
    }

    // 사유별 버킷 시작 날짜별 접수 건. 0인 버킷은 빠지므로 채우기는 호출한 쪽에서
    public Map<String, Map<LocalDate, Long>> countReportsByReasonBucket(LocalDateTime start, LocalDateTime end,
            boolean weekly) {
        Map<String, Map<LocalDate, Long>> counts = new HashMap<>();
        jdbc.query("""
                SELECT reason, CAST(date_trunc(CAST(:unit AS text), created_at) AS DATE) AS bucket, COUNT(*) AS n
                FROM reports WHERE created_at >= :start AND created_at < :end
                GROUP BY 1, 2
                """, range(start, end).addValue("unit", weekly ? "week" : "day"), rs -> {
            counts.computeIfAbsent(rs.getString("reason"), reason -> new HashMap<>())
                    .put(rs.getObject("bucket", LocalDate.class), rs.getLong("n"));
        });
        return counts;
    }

    public Map<String, Long> countReviewTargets(LocalDateTime start, LocalDateTime end) {
        return keyedCounts("""
                SELECT CASE WHEN song_id IS NOT NULL THEN 'SONG'
                            WHEN album_id IS NOT NULL THEN 'ALBUM' ELSE 'ARTIST' END AS k,
                       COUNT(*) AS n
                FROM reviews WHERE deleted_at IS NULL AND created_at >= :start AND created_at < :end
                GROUP BY 1
                """, range(start, end));
    }

    public Map<Integer, Long> countRatingHalves(LocalDateTime start, LocalDateTime end) {
        Map<Integer, Long> counts = new HashMap<>();
        jdbc.query("""
                SELECT rating_half AS k, COUNT(*) AS n
                FROM reviews WHERE deleted_at IS NULL AND created_at >= :start AND created_at < :end
                GROUP BY 1
                """, range(start, end), rs -> {
            counts.put(rs.getInt("k"), rs.getLong("n"));
        });
        return counts;
    }

    // 지금 회원 구성이라 기간과 무관
    public Map<String, Long> countSignupMethods() {
        return keyedCounts("""
                SELECT signup_method AS k, COUNT(*) AS n FROM users WHERE deleted_at IS NULL GROUP BY 1
                """, new MapSqlParameterSource());
    }

    public Map<String, Long> topPreferredGenres(int limit) {
        return keyedCounts("""
                SELECT g.genre AS k, COUNT(*) AS n
                FROM user_preferred_genres g JOIN users u ON u.id = g.user_id
                WHERE u.deleted_at IS NULL
                GROUP BY g.genre ORDER BY n DESC, g.genre LIMIT :limit
                """, new MapSqlParameterSource("limit", limit));
    }

    // 기간 안 가입자(이후 탈퇴 포함)의 깔때기. 단계 조건을 회원마다 한 번씩만 따져 놓고 앞 단계 조건을 누적해 셈.
    // 재방문은 가입 다음 날부터 7일 창이 끝났고 그 창 전체에 방문 기록이 있는 가입자만 대상
    public Funnel funnel(LocalDateTime start, LocalDateTime end, LocalDate today, LocalDate visitsSince) {
        MapSqlParameterSource params = range(start, end)
                .addValue("today", today)
                // 기록이 없으면 조건이 거짓이 되도록 오늘 다음 날
                .addValue("visitsSince", visitsSince == null ? today.plusDays(1) : visitsSince);
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS signups,
                       COUNT(*) FILTER (WHERE verified) AS verified,
                       COUNT(*) FILTER (WHERE verified AND onboarded) AS onboarded,
                       COUNT(*) FILTER (WHERE verified AND onboarded AND rated) AS rated,
                       COUNT(*) FILTER (WHERE verified AND onboarded AND rated AND followed) AS followed,
                       COUNT(*) FILTER (WHERE verified AND onboarded AND rated AND followed AND eligible)
                           AS return_eligible,
                       COUNT(*) FILTER (WHERE verified AND onboarded AND rated AND followed AND eligible AND returned)
                           AS returned
                FROM (
                    SELECT (u.signup_method <> 'PASSWORD' OR u.email_verified_at IS NOT NULL) AS verified,
                           u.onboarded_at IS NOT NULL AS onboarded,
                           EXISTS (SELECT 1 FROM reviews r WHERE r.user_id = u.id AND r.deleted_at IS NULL) AS rated,
                           EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = u.id) AS followed,
                           (CAST(u.created_at AS DATE) + 7 <= :today
                               AND CAST(u.created_at AS DATE) + 1 >= :visitsSince) AS eligible,
                           EXISTS (SELECT 1 FROM user_daily_visits v WHERE v.user_id = u.id
                               AND v.visit_date BETWEEN CAST(u.created_at AS DATE) + 1
                                                    AND CAST(u.created_at AS DATE) + 7) AS returned
                    FROM users u WHERE u.created_at >= :start AND u.created_at < :end
                ) s
                """, params, (rs, rowNum) -> new Funnel(rs.getLong("signups"), rs.getLong("verified"),
                rs.getLong("onboarded"), rs.getLong("rated"), rs.getLong("followed"), rs.getLong("return_eligible"),
                rs.getLong("returned")));
    }

    // 평가·리뷰·글·댓글을 ISO 요일(월 1 ~ 일 7)과 시로 묶음. 0인 칸은 빠지므로 채우기는 호출한 쪽에서
    public List<HourCount> countActivityByWeekdayHour(LocalDateTime start, LocalDateTime end) {
        String relation = Source.REVIEWS.relation + " UNION ALL " + Source.POSTS.relation
                + " UNION ALL " + Source.COMMENTS.relation;
        return jdbc.query("SELECT CAST(EXTRACT(ISODOW FROM s.at) AS INT) AS dow, "
                        + "CAST(EXTRACT(HOUR FROM s.at) AS INT) AS hour, COUNT(*) AS n FROM (" + relation + ") s "
                        + "WHERE s.at >= :start AND s.at < :end GROUP BY 1, 2",
                range(start, end),
                (rs, rowNum) -> new HourCount(rs.getInt("dow"), rs.getInt("hour"), rs.getLong("n")));
    }

    public List<ActiveMember> mostActiveMembers(LocalDateTime start, LocalDateTime end, int limit) {
        return jdbc.query("SELECT u.id, u.username, u.avatar_key, COUNT(*) AS n FROM (" + ACTIVITY_ROWS + ") a "
                        + "JOIN users u ON u.id = a.user_id WHERE u.deleted_at IS NULL "
                        + "GROUP BY u.id, u.username, u.avatar_key ORDER BY n DESC, u.id LIMIT :limit",
                range(start, end).addValue("limit", limit),
                (rs, rowNum) -> new ActiveMember(rs.getLong("id"), rs.getString("username"),
                        rs.getString("avatar_key"), rs.getLong("n")));
    }

    public List<RecentSignup> recentSignups(int limit) {
        return jdbc.query("""
                SELECT id, username, avatar_key, created_at, signup_method FROM users
                WHERE deleted_at IS NULL ORDER BY created_at DESC, id DESC LIMIT :limit
                """, new MapSqlParameterSource("limit", limit),
                (rs, rowNum) -> new RecentSignup(rs.getLong("id"), rs.getString("username"),
                        rs.getString("avatar_key"), rs.getTimestamp("created_at").toLocalDateTime(),
                        rs.getString("signup_method")));
    }

    public Map<LocalDate, Long> countSignupsByWeek(LocalDate fromWeek) {
        return bucketMap("""
                SELECT CAST(date_trunc('week', created_at) AS DATE) AS bucket, COUNT(*) AS n
                FROM users WHERE created_at >= :start GROUP BY 1
                """, new MapSqlParameterSource("start", fromWeek.atStartOfDay()));
    }

    // 가입 주(월요일)와 그 뒤 k번째 주에 한 번이라도 방문한 가입자 수
    public List<CohortReturn> cohortReturns(LocalDate fromWeek) {
        return jdbc.query("""
                SELECT c.cohort, (CAST(date_trunc('week', CAST(v.visit_date AS timestamp)) AS DATE) - c.cohort) / 7 AS k,
                       COUNT(DISTINCT c.id) AS n
                FROM (SELECT id, CAST(date_trunc('week', created_at) AS DATE) AS cohort
                      FROM users WHERE created_at >= :start) c
                JOIN user_daily_visits v ON v.user_id = c.id AND v.visit_date >= c.cohort + 7
                GROUP BY 1, 2
                """, new MapSqlParameterSource("start", fromWeek.atStartOfDay()),
                (rs, rowNum) -> new CohortReturn(rs.getObject("cohort", LocalDate.class), rs.getInt("k"),
                        rs.getLong("n")));
    }

    private Map<LocalDate, Long> bucketMap(String sql, MapSqlParameterSource params) {
        Map<LocalDate, Long> buckets = new HashMap<>();
        jdbc.query(sql, params, rs -> {
            buckets.put(rs.getObject("bucket", LocalDate.class), rs.getLong("n"));
        });
        return buckets;
    }

    private Map<String, Long> keyedCounts(String sql, MapSqlParameterSource params) {
        Map<String, Long> counts = new LinkedHashMap<>();
        jdbc.query(sql, params, rs -> {
            counts.put(rs.getString("k"), rs.getLong("n"));
        });
        return counts;
    }

    private long queryLong(String sql, MapSqlParameterSource params) {
        Long value = jdbc.queryForObject(sql, params, Long.class);
        return value == null ? 0 : value;
    }

    private static MapSqlParameterSource range(LocalDateTime start, LocalDateTime end) {
        return new MapSqlParameterSource().addValue("start", start).addValue("end", end);
    }

    private static MapSqlParameterSource dates(LocalDate from, LocalDate to) {
        return new MapSqlParameterSource().addValue("from", from).addValue("to", to);
    }

    public record MemberCounts(long total, long suspended, long withdrawnInRange) {
    }

    public record HandlingTime(long handledTargets, Double medianSeconds, long withinDay) {
    }

    public record HandledReports(long hidden, long dismissed) {
    }

    public record Funnel(long signups, long verified, long onboarded, long rated, long followed, long returnEligible,
            long returned) {
    }

    public record HourCount(int isoDayOfWeek, int hour, long count) {
    }

    public record ActiveMember(long id, String username, String avatarKey, long activityCount) {
    }

    public record RecentSignup(long id, String username, String avatarKey, LocalDateTime createdAt,
            String signupMethod) {
    }

    public record CohortReturn(LocalDate cohort, int k, long returned) {
    }
}
