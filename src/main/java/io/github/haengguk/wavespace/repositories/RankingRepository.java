package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ReviewSubjectType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

// 순위 집계 전용. 점수 계산과 정렬, 상한을 DB에서 처리해 대상 수와 무관하게 쿼리 한 번으로 끝냄.
@Repository
public class RankingRepository {

    // 행이 없어도 전체 평균을 돌려주기 위해 overall을 기준으로 LEFT JOIN.
    // 전체 평균(C)은 필터·정렬·기간과 무관하게 순위에 오를 수 있는 대상의 삭제되지 않은 리뷰 전체의 평균.
    // counted는 순위에 쓰는 집계. 기간이 없으면 stats 그대로, 있으면 그 기간 리뷰만 다시 집계
    private static final String AGGREGATE_SQL = """
            WITH stats AS (
                %1$s
            ), overall AS (
                SELECT CAST(SUM(half_sum) AS double precision) / 2.0 / NULLIF(SUM(rating_count), 0) AS global_average
                FROM stats
            ), counted AS (
                %4$s
            ), ranked AS (
                SELECT c.target_id, c.rating_count, c.half_sum,
                       (CAST(c.half_sum AS double precision) / 2.0 + :priorWeight * o.global_average)
                           / (c.rating_count + :priorWeight) AS score
                FROM counted c
                CROSS JOIN overall o
                JOIN %2$s t ON t.id = c.target_id
                WHERE c.rating_count >= :minRatings%3$s
                ORDER BY %5$s
                LIMIT :limit
            )
            SELECT o.global_average, r.target_id, r.rating_count, r.half_sum, r.score
            FROM overall o
            LEFT JOIN ranked r ON TRUE
            ORDER BY %6$s
            """;

    private static final String ALL_TIME_COUNTED = "SELECT target_id, rating_count, half_sum FROM stats";

    // 같은 곡의 평가는 어느 판에 남겼든 함께 세고, 스토어에 있는 판 중 가장 먼저 저장된 판을 순위에 표시.
    // 내려간 판에 남긴 평가도 스토어에 다른 판이 있으면 포함
    private static final String SONG_STATS = """
            SELECT shown.id AS target_id, rated.rating_count, rated.half_sum
            FROM (SELECT COALESCE(s.version_group_id, s.id) AS version_key,
                         COUNT(*) AS rating_count, SUM(r.rating_half) AS half_sum
                  FROM reviews r
                  JOIN songs s ON s.id = r.song_id
                  WHERE r.deleted_at IS NULL%1$s
                  GROUP BY COALESCE(s.version_group_id, s.id)) rated
            """ + SongRepository.SHOWN_VERSION_OF_KEY + """
            WHERE shown.id IS NOT NULL
            """;
    // 앨범은 스토어에서 판매 중인 것만. 아티스트는 카탈로그 상태가 없어 모두 대상
    private static final String ALBUM_STATS = """
            SELECT r.album_id AS target_id, COUNT(*) AS rating_count, SUM(r.rating_half) AS half_sum
            FROM reviews r
            JOIN albums t ON t.id = r.album_id
            WHERE r.deleted_at IS NULL AND t.catalog_status = 'ACTIVE'%1$s
            GROUP BY r.album_id
            """;
    private static final String ARTIST_STATS = """
            SELECT r.artist_id AS target_id, COUNT(*) AS rating_count, SUM(r.rating_half) AS half_sum
            FROM reviews r
            WHERE r.deleted_at IS NULL AND r.artist_id IS NOT NULL%1$s
            GROUP BY r.artist_id
            """;
    private static final String ALL_TIME = "";
    private static final String SINCE = " AND r.created_at >= :since";

    private final EntityManager entityManager;

    public RankingRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    // since가 null이면 전체 기간. 아티스트는 연도·장르가 없어 호출자가 빈 필터를 넘김
    public RankingAggregate aggregate(ReviewSubjectType type, RankingFilter filter, RankingOrder order,
            LocalDateTime since, int minRatings, int priorWeight, int limit) {
        String targetTable = switch (type) {
            case SONG -> "songs";
            case ALBUM -> "albums";
            case ARTIST -> "artists";
        };
        String stats = switch (type) {
            case SONG -> SONG_STATS;
            case ALBUM -> ALBUM_STATS;
            case ARTIST -> ARTIST_STATS;
        };
        StringBuilder conditions = new StringBuilder();
        if (filter.yearFrom() != null) {
            conditions.append(" AND t.release_year BETWEEN :yearFrom AND :yearTo");
        }
        if (!filter.genreNames().isEmpty()) {
            conditions.append(" AND lower(t.genre) IN (:genreNames)");
        }

        String counted = since == null ? ALL_TIME_COUNTED : stats.formatted(SINCE);
        Query query = entityManager.createNativeQuery(AGGREGATE_SQL.formatted(stats.formatted(ALL_TIME), targetTable,
                conditions, counted, order.rankedOrder, order.resultOrder));
        query.setParameter("priorWeight", priorWeight);
        query.setParameter("minRatings", minRatings);
        query.setParameter("limit", limit);
        if (since != null) {
            query.setParameter("since", since);
        }
        if (filter.yearFrom() != null) {
            query.setParameter("yearFrom", filter.yearFrom());
            query.setParameter("yearTo", filter.yearTo());
        }
        if (!filter.genreNames().isEmpty()) {
            query.setParameter("genreNames", filter.genreNames());
        }

        List<?> rows = query.getResultList();
        double globalAverage = 0.0;
        List<RankedTarget> targets = new ArrayList<>();
        for (Object row : rows) {
            Object[] columns = (Object[]) row;
            if (columns[0] != null) {
                globalAverage = ((Number) columns[0]).doubleValue();
            }
            if (columns[1] != null) {
                targets.add(new RankedTarget(((Number) columns[1]).longValue(), ((Number) columns[2]).longValue(),
                        ((Number) columns[3]).longValue(), ((Number) columns[4]).doubleValue()));
            }
        }
        return new RankingAggregate(globalAverage, targets);
    }

    // SCORE: 베이지안 점수, COUNT: 평가 수 다음 평균. 마지막은 대상 id로 순서 고정
    public enum RankingOrder {
        SCORE("score DESC, c.rating_count DESC, c.target_id",
                "r.score DESC NULLS LAST, r.rating_count DESC, r.target_id"),
        COUNT("c.rating_count DESC, CAST(c.half_sum AS double precision) / c.rating_count DESC, c.target_id",
                "r.rating_count DESC NULLS LAST, CAST(r.half_sum AS double precision) / r.rating_count DESC, r.target_id");

        private final String rankedOrder;
        private final String resultOrder;

        RankingOrder(String rankedOrder, String resultOrder) {
            this.rankedOrder = rankedOrder;
            this.resultOrder = resultOrder;
        }
    }

    // yearFrom이 null이면 연도 필터 없음. 장르 이름은 소문자로 비교
    public record RankingFilter(Integer yearFrom, Integer yearTo, List<String> genreNames) {
    }

    // halfSum은 반 별점 단위(0.5점 = 1) 합계. 반올림 전 평균 복원용
    public record RankedTarget(long targetId, long ratingCount, long halfSum, double score) {

        public double average() {
            return halfSum / 2.0 / ratingCount;
        }
    }

    public record RankingAggregate(double globalAverage, List<RankedTarget> targets) {
    }
}
