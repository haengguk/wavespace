package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.MemberSort;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.support.PageableExecutionUtils;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

// 회원 목록·이름 검색. 정렬과 이름 조건 조합마다 메서드를 늘리지 않도록 SQL 조각을 조립.
// 운영자는 회원으로 치지 않아 목록과 검색 모두에서 제외. 조각은 모두 상수이고 사용자 입력은 매개변수로만 전달
@Repository
public class MemberBrowseRepository {

    // 기간 안의 삭제되지 않은 리뷰 수와 그 리뷰들이 받은 좋아요 합. idx_reviews_created_at_live 사용
    private static final String RECENT_JOIN = """
             LEFT JOIN (
                SELECT r.user_id, COUNT(*) AS review_count, SUM(r.like_count) AS like_sum
                FROM reviews r
                WHERE r.deleted_at IS NULL AND r.created_at >= :since
                GROUP BY r.user_id
            ) recent ON recent.user_id = u.id""";

    // 탈퇴한 팔로워는 프로필의 팔로워 수와 같게 제외
    private static final String FOLLOWER_JOIN = """
             LEFT JOIN (
                SELECT f.followee_id, COUNT(*) AS follower_count
                FROM follows f
                JOIN users follower ON follower.id = f.follower_id
                WHERE follower.deleted_at IS NULL
                GROUP BY f.followee_id
            ) fc ON fc.followee_id = u.id""";

    // 보는 사람의 취향 이웃만. idx_taste_neighbors_rank를 순위 순서대로 읽음
    private static final String TASTE_JOIN =
            " JOIN taste_neighbors tn ON tn.neighbor_id = u.id AND tn.user_id = :viewerId";

    private static final String NAME_CONTAINS = " AND " + UsernameMatch.CONTAINS;
    private static final String NAME_RANK = UsernameMatch.RANK + ", ";

    // 앞부분 일치는 idx_users_username_lower 사용. 이름이 짧을수록 입력과 가까움
    private static final String PREFIX_SQL = """
            SELECT u.id FROM users u
            WHERE u.deleted_at IS NULL AND u.role = 'USER' AND lower(u.username) LIKE :prefix ESCAPE '\\'
            ORDER BY char_length(u.username), u.id
            """;

    private static final String CONTAINS_SQL = """
            SELECT u.id FROM users u
            WHERE u.deleted_at IS NULL AND u.role = 'USER' AND lower(u.username) LIKE :contains ESCAPE '\\'
              AND lower(u.username) NOT LIKE :prefix ESCAPE '\\'
            ORDER BY char_length(u.username), u.id
            """;

    private final EntityManager entityManager;

    public MemberBrowseRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    // recentReviewCount는 활발한 순일 때만 값이 있음
    public record MemberRow(long userId, Long recentReviewCount) {
    }

    // name은 소문자로 맞춘 검색어, 없으면 null. 이름이 있으면 활발한 순이어도 최근 리뷰가 없는 회원을 빼지 않음.
    // viewerId는 취향 순일 때만 씀
    public Page<MemberRow> browse(MemberSort sort, String name, LocalDateTime activeSince, Long viewerId,
            Pageable pageable) {
        boolean active = sort == MemberSort.ACTIVE;
        boolean taste = sort == MemberSort.TASTE;
        String join = switch (sort) {
            case ACTIVE -> RECENT_JOIN;
            case FOLLOWERS -> FOLLOWER_JOIN;
            case NEW -> "";
            case TASTE -> TASTE_JOIN;
        };
        String where = whereClause(active, name);
        String recentColumn = active ? "recent.review_count" : "CAST(NULL AS bigint)";
        String order = (name == null ? "" : NAME_RANK) + orderClause(sort);

        Query query = entityManager.createNativeQuery(
                "SELECT u.id, " + recentColumn + " FROM users u" + join + where + " ORDER BY " + order);
        bind(query, active, taste ? viewerId : null, name, activeSince, true);
        query.setFirstResult((int) pageable.getOffset());
        query.setMaxResults(pageable.getPageSize());
        @SuppressWarnings("unchecked")
        List<Object[]> rows = query.getResultList();
        List<MemberRow> content = rows.stream()
                .map(row -> new MemberRow(((Number) row[0]).longValue(), recentCount(row[1], active)))
                .toList();

        return PageableExecutionUtils.getPage(content, pageable, () -> {
            // 최근 리뷰 조인은 활발한 순에서 회원을 거를 때만, 이웃 조인은 취향 순에서 늘 필요
            boolean filtersActive = active && name == null;
            String countJoin = filtersActive ? RECENT_JOIN : taste ? TASTE_JOIN : "";
            Query count = entityManager.createNativeQuery("SELECT COUNT(*) FROM users u" + countJoin + where);
            bind(count, filtersActive, taste ? viewerId : null, name, activeSince, false);
            return ((Number) count.getSingleResult()).longValue();
        });
    }

    // 팔레트용. 앞부분 일치로 limit을 채우지 못할 때만 순차 탐색인 포함 검색을 함
    public List<Long> searchIds(String name, int limit) {
        List<Long> ids = new ArrayList<>(ids(PREFIX_SQL, name, limit, false));
        if (ids.size() < limit) {
            ids.addAll(ids(CONTAINS_SQL, name, limit - ids.size(), true));
        }
        return ids;
    }

    private List<Long> ids(String sql, String name, int limit, boolean contains) {
        Query query = entityManager.createNativeQuery(sql);
        query.setParameter("prefix", UsernameMatch.prefix(name));
        if (contains) {
            query.setParameter("contains", UsernameMatch.contains(name));
        }
        query.setMaxResults(limit);
        @SuppressWarnings("unchecked")
        List<Number> rows = query.getResultList();
        return rows.stream().map(Number::longValue).toList();
    }

    // 검색어가 있는 활발한 순에서는 최근 리뷰가 없는 회원도 나오므로 0
    private static Long recentCount(Object value, boolean active) {
        if (value != null) {
            return ((Number) value).longValue();
        }
        return active ? Long.valueOf(0L) : null;
    }

    private static String whereClause(boolean active, String name) {
        StringBuilder where = new StringBuilder(" WHERE u.deleted_at IS NULL AND u.role = 'USER'");
        if (name != null) {
            where.append(NAME_CONTAINS);
        } else if (active) {
            where.append(" AND recent.user_id IS NOT NULL");
        }
        return where.toString();
    }

    // 마지막은 id로 순서 고정. 같은 값이 많아도 페이지 사이에 행이 겹치거나 빠지지 않음
    private static String orderClause(MemberSort sort) {
        return switch (sort) {
            case ACTIVE -> "COALESCE(recent.review_count, 0) DESC, COALESCE(recent.like_sum, 0) DESC, u.id DESC";
            case FOLLOWERS -> "COALESCE(fc.follower_count, 0) DESC, u.id DESC";
            // 가입 시각 열이 없어 증가만 하는 id를 가입 순서로 사용
            case NEW -> "u.id DESC";
            // 순위 인덱스와 같은 순서라 정렬 없이 읽음
            case TASTE -> "tn.rank_score DESC, tn.neighbor_id";
        };
    }

    private static void bind(Query query, boolean recentJoined, Long tasteViewerId, String name,
            LocalDateTime activeSince, boolean ranked) {
        if (recentJoined) {
            query.setParameter("since", activeSince);
        }
        if (tasteViewerId != null) {
            query.setParameter("viewerId", tasteViewerId);
        }
        if (name != null) {
            UsernameMatch.bind(query, name, ranked);
        }
    }
}
