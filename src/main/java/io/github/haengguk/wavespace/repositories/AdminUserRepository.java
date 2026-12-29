package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.AdminUserFilter;
import io.github.haengguk.wavespace.dto.AdminUserSort;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.support.PageableExecutionUtils;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// 관리자 회원 조회. 정렬·조건 조합은 상수 SQL 조각으로 조립하고 사용자 입력은 매개변수로만 전달.
// Hibernate 통계로 쿼리 수를 확인할 수 있도록 EntityManager 네이티브 쿼리 사용
@Repository
public class AdminUserRepository {

    // 신고 대상 6종과 작성자. 삭제된 대상도 받은 신고에 포함
    private static final String AUTHORED_TARGETS = """
            SELECT 'REVIEW' AS target_type, id AS target_id, user_id FROM reviews
            UNION ALL SELECT 'POST', id, user_id FROM posts
            UNION ALL SELECT 'POST_COMMENT', id, user_id FROM post_comments
            UNION ALL SELECT 'LIST', id, user_id FROM lists
            UNION ALL SELECT 'LIST_COMMENT', id, user_id FROM list_comments
            UNION ALL SELECT 'REVIEW_COMMENT', id, user_id FROM review_comments""";

    private static final String RECEIVED_REPORTS = " FROM reports r JOIN (" + AUTHORED_TARGETS + ") t"
            + " ON t.target_type = r.target_type AND t.target_id = r.target_id";

    private static final String WRITINGS = """
            SELECT 'REVIEW' AS target_type, id, created_at, user_id FROM reviews
            UNION ALL SELECT 'POST', id, created_at, user_id FROM posts
            UNION ALL SELECT 'POST_COMMENT', id, created_at, user_id FROM post_comments
            UNION ALL SELECT 'LIST', id, created_at, user_id FROM lists
            UNION ALL SELECT 'LIST_COMMENT', id, created_at, user_id FROM list_comments
            UNION ALL SELECT 'REVIEW_COMMENT', id, created_at, user_id FROM review_comments""";

    private static final String LAST_VISIT_JOIN = """
             LEFT JOIN (
                SELECT user_id, MAX(visit_date) AS last_visit FROM user_daily_visits GROUP BY user_id
            ) lv ON lv.user_id = u.id""";

    private static final String REVIEW_COUNT_JOIN = """
             LEFT JOIN (
                SELECT user_id, COUNT(*) AS n FROM reviews WHERE deleted_at IS NULL GROUP BY user_id
            ) rc ON rc.user_id = u.id""";

    private static final String REPORT_COUNT_JOIN = " LEFT JOIN (SELECT t.user_id, COUNT(*) AS n"
            + RECEIVED_REPORTS + " GROUP BY t.user_id) rr ON rr.user_id = u.id";

    // 관리자 검색만 로그인 아이디 정확 일치도 포함. 공개 회원 검색에는 넣지 않음
    private static final String LOGIN_ID_EXACT = "lower(u.login_id) = :loginId";
    private static final String NAME_RANK = "CASE WHEN " + LOGIN_ID_EXACT + " THEN 0 ELSE " + UsernameMatch.RANK + " END";

    private static final String ROW_COLUMNS =
            "u.id, u.username, u.role, u.created_at, u.signup_method, u.suspended_until, u.deleted_at, "
                    + "u.avatar_key";

    private final EntityManager entityManager;

    public AdminUserRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    public enum SearchKind {
        NONE,
        EMAIL,
        ID,
        NAME
    }

    // text는 소문자로 맞춘 이메일·사용자 이름·로그인 아이디, id는 회원 번호
    public record Search(SearchKind kind, String text, Long id) {

        public static final Search NONE = new Search(SearchKind.NONE, null, null);
    }

    public record UserRow(long id, String username, String role, LocalDateTime createdAt, String signupMethod,
            LocalDateTime suspendedUntil, LocalDateTime deletedAt, String avatarKey) {
    }

    public record IdentityRow(String provider, LocalDateTime linkedAt, LocalDateTime lastLoginAt) {
    }

    public record ActivityCounts(long reviews, long posts, long comments, long lists, long listens, long followers,
            long following) {
    }

    // targetType은 ReportTargetType 이름
    public record WeekActivityRow(LocalDate weekStart, long reviews, long posts, long comments, long lists,
            long listens, long followers) {
    }

    public record DigActionCounts(long save, long skip, long rate) {
    }

    public record TargetRow(String targetType, long targetId, LocalDateTime at) {
    }

    public record ReportCounts(long received, long hidden, long dismissed) {
    }

    public record ReportedTargetRow(String targetType, long targetId, LocalDateTime lastReportedAt, long reportCount,
            long receivedCount, boolean hidden) {
    }

    // 이름 검색이면 정렬보다 이름 일치 순서가 먼저. 마지막은 id로 순서 고정
    public Page<UserRow> browse(Search search, AdminUserFilter filter, AdminUserSort sort, LocalDateTime now,
            Pageable pageable) {
        String join = switch (sort) {
            case RECENT -> "";
            case LAST_VISIT -> LAST_VISIT_JOIN;
            case REVIEWS -> REVIEW_COUNT_JOIN;
            case REPORTS -> REPORT_COUNT_JOIN;
        };
        String where = whereClause(search, filter);
        boolean ranked = search.kind() == SearchKind.NAME;
        String order = (ranked ? NAME_RANK + ", " : "") + orderClause(sort);

        Query query = entityManager.createNativeQuery(
                "SELECT " + ROW_COLUMNS + " FROM users u" + join + where + " ORDER BY " + order);
        bind(query, search, filter, now, ranked);
        query.setFirstResult((int) pageable.getOffset());
        query.setMaxResults(pageable.getPageSize());
        List<UserRow> content = rows(query).stream()
                .map(row -> new UserRow(longOf(row[0]), (String) row[1], (String) row[2], dateTimeOf(row[3]),
                        (String) row[4], dateTimeOf(row[5]), dateTimeOf(row[6]), (String) row[7]))
                .toList();

        return PageableExecutionUtils.getPage(content, pageable, () -> {
            Query count = entityManager.createNativeQuery("SELECT COUNT(*) FROM users u" + where);
            bind(count, search, filter, now, false);
            return longOf(count.getSingleResult());
        });
    }

    public Map<Long, LocalDate> lastVisits(Collection<Long> userIds) {
        Query query = entityManager.createNativeQuery("""
                SELECT user_id, MAX(visit_date) FROM user_daily_visits WHERE user_id IN (:ids) GROUP BY user_id
                """);
        query.setParameter("ids", userIds);
        Map<Long, LocalDate> result = new HashMap<>();
        for (Object[] row : rows(query)) {
            result.put(longOf(row[0]), dateOf(row[1]));
        }
        return result;
    }

    public Map<Long, Long> liveReviewCounts(Collection<Long> userIds) {
        return countsByUser("SELECT user_id, COUNT(*) FROM reviews"
                + " WHERE deleted_at IS NULL AND user_id IN (:ids) GROUP BY user_id", userIds);
    }

    public Map<Long, Long> livePostCounts(Collection<Long> userIds) {
        return countsByUser("SELECT user_id, COUNT(*) FROM posts"
                + " WHERE deleted_at IS NULL AND user_id IN (:ids) GROUP BY user_id", userIds);
    }

    public Map<Long, Long> receivedReportCounts(Collection<Long> userIds) {
        return countsByUser("SELECT t.user_id, COUNT(*)" + RECEIVED_REPORTS
                + " WHERE t.user_id IN (:ids) GROUP BY t.user_id", userIds);
    }

    public List<IdentityRow> identities(Long userId) {
        Query query = entityManager.createNativeQuery("""
                SELECT provider, created_at, last_login_at FROM user_identities
                WHERE user_id = :userId ORDER BY created_at, id
                """);
        query.setParameter("userId", userId);
        return rows(query).stream()
                .map(row -> new IdentityRow((String) row[0], dateTimeOf(row[1]), dateTimeOf(row[2])))
                .toList();
    }

    public List<LocalDate> visitDates(Long userId, LocalDate from, LocalDate to) {
        Query query = entityManager.createNativeQuery("""
                SELECT visit_date FROM user_daily_visits
                WHERE user_id = :userId AND visit_date BETWEEN :from AND :to ORDER BY visit_date
                """);
        query.setParameter("userId", userId);
        query.setParameter("from", from);
        query.setParameter("to", to);
        @SuppressWarnings("unchecked")
        List<Object> dates = query.getResultList();
        return dates.stream().map(AdminUserRepository::dateOf).toList();
    }

    // 목록 한 페이지 회원들의 기간 안 방문한 날. 방문이 없는 회원은 빠짐
    public Map<Long, List<LocalDate>> visitDatesByUser(Collection<Long> userIds, LocalDate from, LocalDate to) {
        Query query = entityManager.createNativeQuery("""
                SELECT user_id, visit_date FROM user_daily_visits
                WHERE user_id IN (:ids) AND visit_date BETWEEN :from AND :to ORDER BY user_id, visit_date
                """);
        query.setParameter("ids", userIds);
        query.setParameter("from", from);
        query.setParameter("to", to);
        Map<Long, List<LocalDate>> result = new HashMap<>();
        for (Object[] row : rows(query)) {
            result.computeIfAbsent(longOf(row[0]), id -> new ArrayList<>()).add(dateOf(row[1]));
        }
        return result;
    }

    // 주 시작(월요일)별 새로 쓴 수. 활동 합계와 같은 기준(지운 것 빼고, 팔로워는 탈퇴하지 않은 상대만). 0인 주는 빠짐
    public List<WeekActivityRow> weeklyActivity(Long userId, LocalDate fromWeek) {
        Query query = entityManager.createNativeQuery("""
                SELECT CAST(date_trunc('week', a.at) AS DATE) AS week,
                       COUNT(*) FILTER (WHERE a.kind = 'REVIEW'),
                       COUNT(*) FILTER (WHERE a.kind = 'POST'),
                       COUNT(*) FILTER (WHERE a.kind = 'COMMENT'),
                       COUNT(*) FILTER (WHERE a.kind = 'LIST'),
                       COUNT(*) FILTER (WHERE a.kind = 'LISTEN'),
                       COUNT(*) FILTER (WHERE a.kind = 'FOLLOWER')
                FROM (SELECT 'REVIEW' AS kind, created_at AS at FROM reviews
                      WHERE user_id = :userId AND deleted_at IS NULL
                      UNION ALL SELECT 'POST', created_at FROM posts WHERE user_id = :userId AND deleted_at IS NULL
                      UNION ALL SELECT 'COMMENT', created_at FROM post_comments
                      WHERE user_id = :userId AND deleted_at IS NULL
                      UNION ALL SELECT 'COMMENT', created_at FROM review_comments
                      WHERE user_id = :userId AND deleted_at IS NULL
                      UNION ALL SELECT 'COMMENT', created_at FROM list_comments
                      WHERE user_id = :userId AND deleted_at IS NULL
                      UNION ALL SELECT 'LIST', created_at FROM lists WHERE user_id = :userId AND deleted_at IS NULL
                      UNION ALL SELECT 'LISTEN', created_at FROM listens WHERE user_id = :userId
                      UNION ALL SELECT 'FOLLOWER', f.created_at FROM follows f JOIN users x ON x.id = f.follower_id
                      WHERE f.followee_id = :userId AND x.deleted_at IS NULL) a
                WHERE a.at >= :since
                GROUP BY 1
                """);
        query.setParameter("userId", userId);
        query.setParameter("since", fromWeek.atStartOfDay());
        return rows(query).stream()
                .map(row -> new WeekActivityRow(dateOf(row[0]), longOf(row[1]), longOf(row[2]), longOf(row[3]),
                        longOf(row[4]), longOf(row[5]), longOf(row[6])))
                .toList();
    }

    // 지금 판단만 남는 기록이라 회원이 곡마다 마지막으로 내린 판단
    public DigActionCounts digActions(Long userId) {
        Query query = entityManager.createNativeQuery("""
                SELECT COUNT(*) FILTER (WHERE action = 'SAVE'), COUNT(*) FILTER (WHERE action = 'SKIP'),
                       COUNT(*) FILTER (WHERE action = 'RATE')
                FROM dig_feedback WHERE user_id = :userId
                """);
        query.setParameter("userId", userId);
        Object[] row = (Object[]) query.getSingleResult();
        return new DigActionCounts(longOf(row[0]), longOf(row[1]), longOf(row[2]));
    }

    // 서비스 전체 방문 기록이 시작된 날. 기록이 없으면 null
    public LocalDate visitsSince() {
        return dateOf(entityManager.createNativeQuery("SELECT MIN(visit_date) FROM user_daily_visits")
                .getSingleResult());
    }

    public ActivityCounts activity(Long userId) {
        Query query = entityManager.createNativeQuery("""
                SELECT
                    (SELECT COUNT(*) FROM reviews WHERE user_id = :userId AND deleted_at IS NULL),
                    (SELECT COUNT(*) FROM posts WHERE user_id = :userId AND deleted_at IS NULL),
                    (SELECT COUNT(*) FROM post_comments WHERE user_id = :userId AND deleted_at IS NULL)
                      + (SELECT COUNT(*) FROM review_comments WHERE user_id = :userId AND deleted_at IS NULL)
                      + (SELECT COUNT(*) FROM list_comments WHERE user_id = :userId AND deleted_at IS NULL),
                    (SELECT COUNT(*) FROM lists WHERE user_id = :userId AND deleted_at IS NULL),
                    (SELECT COUNT(*) FROM listens WHERE user_id = :userId),
                    (SELECT COUNT(*) FROM follows f JOIN users x ON x.id = f.follower_id
                     WHERE f.followee_id = :userId AND x.deleted_at IS NULL),
                    (SELECT COUNT(*) FROM follows f JOIN users x ON x.id = f.followee_id
                     WHERE f.follower_id = :userId AND x.deleted_at IS NULL)
                """);
        query.setParameter("userId", userId);
        Object[] row = (Object[]) query.getSingleResult();
        return new ActivityCounts(longOf(row[0]), longOf(row[1]), longOf(row[2]), longOf(row[3]), longOf(row[4]),
                longOf(row[5]), longOf(row[6]));
    }

    // 6종을 합쳐 작성 시각 역순. 삭제된 것도 포함
    public List<TargetRow> recentWritings(Long userId, int limit) {
        Query query = entityManager.createNativeQuery("SELECT w.target_type, w.id, w.created_at FROM ("
                + WRITINGS + ") w WHERE w.user_id = :userId ORDER BY w.created_at DESC, w.id DESC");
        query.setParameter("userId", userId);
        query.setMaxResults(limit);
        return rows(query).stream()
                .map(row -> new TargetRow((String) row[0], longOf(row[1]), dateTimeOf(row[2])))
                .toList();
    }

    // 이 회원이 쓴 것 중 관리자가 숨긴 대상. 신고 처리로 숨긴 것과 신고 없이 바로 숨긴 것
    public List<TargetRow> hiddenTargets(Long userId) {
        Query query = entityManager.createNativeQuery("SELECT r.target_type, r.target_id"
                + RECEIVED_REPORTS + " WHERE t.user_id = :userId AND r.action = 'HIDE'"
                + " UNION SELECT l.target_type, l.target_id FROM admin_audit_logs l"
                + " WHERE l.subject_user_id = :userId AND l.action = 'CONTENT_HIDE'");
        query.setParameter("userId", userId);
        return rows(query).stream()
                .map(row -> new TargetRow((String) row[0], longOf(row[1]), null))
                .toList();
    }

    public ReportCounts reportCounts(Long userId) {
        Query query = entityManager.createNativeQuery("SELECT"
                + " COUNT(*) FILTER (WHERE r.status = 'RECEIVED'),"
                + " COUNT(*) FILTER (WHERE r.action = 'HIDE'),"
                + " COUNT(*) FILTER (WHERE r.action = 'DISMISS')"
                + RECEIVED_REPORTS + " WHERE t.user_id = :userId");
        query.setParameter("userId", userId);
        Object[] row = (Object[]) query.getSingleResult();
        return new ReportCounts(longOf(row[0]), longOf(row[1]), longOf(row[2]));
    }

    public List<ReportedTargetRow> recentReportedTargets(Long userId, int limit) {
        Query query = entityManager.createNativeQuery("SELECT r.target_type, r.target_id, MAX(r.created_at),"
                + " COUNT(*), COUNT(*) FILTER (WHERE r.status = 'RECEIVED'), BOOL_OR(r.action = 'HIDE')"
                + RECEIVED_REPORTS + " WHERE t.user_id = :userId"
                + " GROUP BY r.target_type, r.target_id ORDER BY MAX(r.created_at) DESC, r.target_id DESC");
        query.setParameter("userId", userId);
        query.setMaxResults(limit);
        return rows(query).stream()
                .map(row -> new ReportedTargetRow((String) row[0], longOf(row[1]), dateTimeOf(row[2]),
                        longOf(row[3]), longOf(row[4]), Boolean.TRUE.equals(row[5])))
                .toList();
    }

    private static String whereClause(Search search, AdminUserFilter filter) {
        StringBuilder where = new StringBuilder(" WHERE TRUE");
        switch (search.kind()) {
            case NONE -> {
            }
            case EMAIL -> where.append(" AND lower(u.email) = :email");
            case ID -> where.append(" AND u.id = :userId");
            case NAME -> where.append(" AND (").append(UsernameMatch.CONTAINS).append(" OR ").append(LOGIN_ID_EXACT)
                    .append(")");
        }
        switch (filter) {
            case ALL -> {
            }
            case ACTIVE -> where.append(" AND u.deleted_at IS NULL")
                    .append(" AND (u.suspended_until IS NULL OR u.suspended_until <= :now)");
            case SUSPENDED -> where.append(" AND u.deleted_at IS NULL AND u.suspended_until > :now");
            case WITHDRAWN -> where.append(" AND u.deleted_at IS NOT NULL");
            case ADMIN -> where.append(" AND u.deleted_at IS NULL AND u.role = 'ADMIN'");
        }
        return where.toString();
    }

    private static String orderClause(AdminUserSort sort) {
        return switch (sort) {
            case RECENT -> "u.created_at DESC, u.id DESC";
            case LAST_VISIT -> "lv.last_visit DESC NULLS LAST, u.id DESC";
            case REVIEWS -> "COALESCE(rc.n, 0) DESC, u.id DESC";
            case REPORTS -> "COALESCE(rr.n, 0) DESC, u.id DESC";
        };
    }

    private static void bind(Query query, Search search, AdminUserFilter filter, LocalDateTime now,
            boolean ranked) {
        switch (search.kind()) {
            case NONE -> {
            }
            case EMAIL -> query.setParameter("email", search.text());
            case ID -> query.setParameter("userId", search.id());
            case NAME -> {
                UsernameMatch.bind(query, search.text(), ranked);
                query.setParameter("loginId", search.text());
            }
        }
        if (filter == AdminUserFilter.ACTIVE || filter == AdminUserFilter.SUSPENDED) {
            query.setParameter("now", now);
        }
    }

    private Map<Long, Long> countsByUser(String sql, Collection<Long> userIds) {
        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("ids", userIds);
        Map<Long, Long> result = new HashMap<>();
        for (Object[] row : rows(query)) {
            result.put(longOf(row[0]), longOf(row[1]));
        }
        return result;
    }

    @SuppressWarnings("unchecked")
    private static List<Object[]> rows(Query query) {
        return query.getResultList();
    }

    private static long longOf(Object value) {
        return ((Number) value).longValue();
    }

    // 드라이버·Hibernate 설정에 따라 java.sql 또는 java.time으로 옴
    private static LocalDateTime dateTimeOf(Object value) {
        if (value instanceof Timestamp timestamp) {
            return timestamp.toLocalDateTime();
        }
        return (LocalDateTime) value;
    }

    private static LocalDate dateOf(Object value) {
        if (value instanceof Date date) {
            return date.toLocalDate();
        }
        return (LocalDate) value;
    }
}
