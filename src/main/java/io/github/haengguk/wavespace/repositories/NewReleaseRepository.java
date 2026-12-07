package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.RecordType;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

// 신보 목록 전용. 발매 후 반응 수와 오늘 차트 순위를 붙여 정렬까지 쿼리 한 번으로 처리
@Repository
public class NewReleaseRepository {

    // 반응은 발매일 이후 앨범 리뷰와 수록곡 리뷰. 발매 전 선공개 곡 평가는 이 발매의 화제로 치지 않음.
    // 차트는 매일 통째로 바뀌므로 지금 남은 행이 오늘 차트
    private static final String SQL = """
            WITH candidates AS (
                SELECT a.id, a.itunes_collection_id, a.release_date
                FROM albums a
                WHERE a.catalog_status = 'ACTIVE'
                  AND a.release_date BETWEEN :from AND :to%1$s
            ), reactions AS (
                SELECT x.album_id, COUNT(*) AS reaction_count
                FROM (
                    SELECT c.id AS album_id
                    FROM candidates c
                    JOIN reviews r ON r.album_id = c.id
                    WHERE r.deleted_at IS NULL AND r.created_at >= c.release_date
                    UNION ALL
                    SELECT c.id
                    FROM candidates c
                    JOIN songs s ON s.itunes_collection_id = c.itunes_collection_id
                    JOIN reviews r ON r.song_id = s.id
                    WHERE r.deleted_at IS NULL AND r.created_at >= c.release_date
                ) x
                GROUP BY x.album_id
            ), kr AS (
                SELECT itunes_collection_id, MIN(rank) AS chart_rank
                FROM chart_entries
                WHERE country = 'KR' AND chart_type = 'ALBUMS' AND itunes_collection_id IS NOT NULL
                GROUP BY itunes_collection_id
            ), us AS (
                SELECT itunes_collection_id, MIN(rank) AS chart_rank
                FROM chart_entries
                WHERE country = 'US' AND chart_type = 'ALBUMS' AND itunes_collection_id IS NOT NULL
                GROUP BY itunes_collection_id
            )
            SELECT a.itunes_collection_id, a.title, a.artist, a.image_url, a.release_date, a.record_type, a.genre,
                   COALESCE(re.reaction_count, 0) AS reaction_count,
                   CASE WHEN a.review_count > 0 THEN a.average_rating END AS average_rating,
                   kr.chart_rank AS kr_rank
            FROM candidates c
            JOIN albums a ON a.id = c.id
            LEFT JOIN reactions re ON re.album_id = c.id
            LEFT JOIN kr ON kr.itunes_collection_id = c.itunes_collection_id
            LEFT JOIN us ON us.itunes_collection_id = c.itunes_collection_id
            ORDER BY %2$s
            LIMIT :limit
            """;

    private final EntityManager entityManager;

    public NewReleaseRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    public List<NewReleaseRow> find(NewReleaseFilter filter, NewReleaseOrder order, int limit) {
        StringBuilder conditions = new StringBuilder();
        if (!filter.recordTypes().isEmpty()) {
            conditions.append(" AND a.record_type IN (:recordTypes)");
        }
        if (!filter.genreNames().isEmpty()) {
            conditions.append(" AND lower(a.genre) IN (:genreNames)");
        }
        Query query = entityManager.createNativeQuery(SQL.formatted(conditions, order.orderBy));
        query.setParameter("from", filter.from());
        query.setParameter("to", filter.to());
        query.setParameter("limit", limit);
        if (!filter.recordTypes().isEmpty()) {
            query.setParameter("recordTypes", filter.recordTypes().stream().map(RecordType::name).toList());
        }
        if (!filter.genreNames().isEmpty()) {
            query.setParameter("genreNames", filter.genreNames());
        }

        List<NewReleaseRow> rows = new ArrayList<>();
        for (Object row : query.getResultList()) {
            Object[] columns = (Object[]) row;
            rows.add(new NewReleaseRow(
                    ((Number) columns[0]).longValue(),
                    (String) columns[1],
                    (String) columns[2],
                    (String) columns[3],
                    toLocalDate(columns[4]),
                    columns[5] == null ? null : RecordType.valueOf((String) columns[5]),
                    (String) columns[6],
                    ((Number) columns[7]).longValue(),
                    columns[8] == null ? null : ((Number) columns[8]).doubleValue(),
                    columns[9] == null ? null : ((Number) columns[9]).intValue()));
        }
        return rows;
    }

    // 드라이버·Hibernate 설정에 따라 DATE 열이 java.sql.Date 또는 LocalDate로 옴
    private static LocalDate toLocalDate(Object value) {
        if (value instanceof Date date) {
            return date.toLocalDate();
        }
        return (LocalDate) value;
    }

    // HOT: 발매 후 반응 수 → KR 차트 → US 차트 → 발매일, LATEST: 발매일 → KR 차트. 마지막은 앨범 id로 순서 고정
    public enum NewReleaseOrder {
        HOT("COALESCE(re.reaction_count, 0) DESC, kr.chart_rank ASC NULLS LAST, us.chart_rank ASC NULLS LAST, "
                + "c.release_date DESC, c.id DESC"),
        LATEST("c.release_date DESC, kr.chart_rank ASC NULLS LAST, c.id DESC");

        private final String orderBy;

        NewReleaseOrder(String orderBy) {
            this.orderBy = orderBy;
        }
    }

    // recordTypes·genreNames가 비어 있으면 그 조건 없음. 장르 이름은 소문자로 비교
    public record NewReleaseFilter(LocalDate from, LocalDate to, List<RecordType> recordTypes,
            List<String> genreNames) {
    }

    public record NewReleaseRow(long itunesCollectionId, String title, String artist, String imageUrl,
            LocalDate releaseDate, RecordType recordType, String genre, long reactionCount, Double averageRating,
            Integer krChartRank) {
    }
}
