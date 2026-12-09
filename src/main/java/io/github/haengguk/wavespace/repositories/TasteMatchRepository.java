package io.github.haengguk.wavespace.repositories;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;

// 취향 일치 재료 조회. 곡·앨범·아티스트 리뷰를 사용자별 아티스트 점수로 모으는 집계라 네이티브 SQL
@Repository
public class TasteMatchRepository {

    // overlapCount는 두 사람 모두 점수가 있는 아티스트 수, gapHalf는 그 점수 차(반 단위) 평균. 겹침이 없으면 gapHalf는 null
    public record PairStats(int overlapCount, BigDecimal gapHalf) {
    }

    public record SharedArtistRow(long itunesArtistId, String name) {
    }

    private static final String PAIR_SCORED = scored("AND r.user_id IN (:viewerId, :targetId)");

    private final NamedParameterJdbcTemplate jdbc;

    public TasteMatchRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public PairStats findPairStats(long viewerId, long targetId) {
        return jdbc.queryForObject("WITH " + PAIR_SCORED + """
                SELECT COUNT(*) AS overlap_count, AVG(ABS(mine.score_half - theirs.score_half)) AS gap_half
                FROM scored mine
                JOIN scored theirs ON theirs.artist_key = mine.artist_key
                WHERE mine.user_id = :viewerId AND theirs.user_id = :targetId
                """, pair(viewerId, targetId),
                (rs, row) -> new PairStats(rs.getInt("overlap_count"), rs.getBigDecimal("gap_half")));
    }

    // 두 사람 모두 minScoreHalf 이상인 아티스트를 두 점수 합이 큰 순으로. 이름은 아티스트 화면의 표기를 먼저
    public List<SharedArtistRow> findSharedFavorites(long viewerId, long targetId, int minScoreHalf, int limit) {
        MapSqlParameterSource params = pair(viewerId, targetId)
                .addValue("minScoreHalf", minScoreHalf)
                .addValue("limit", limit);
        return jdbc.query("WITH " + PAIR_SCORED + """
                SELECT mine.artist_key, COALESCE(artist.name, mine.artist_name, theirs.artist_name) AS name
                FROM scored mine
                JOIN scored theirs ON theirs.artist_key = mine.artist_key
                LEFT JOIN artists artist ON artist.itunes_artist_id = mine.artist_key
                WHERE mine.user_id = :viewerId AND theirs.user_id = :targetId
                  AND mine.score_half >= :minScoreHalf AND theirs.score_half >= :minScoreHalf
                ORDER BY mine.score_half + theirs.score_half DESC, mine.artist_key
                LIMIT :limit
                """, params, (rs, row) -> new SharedArtistRow(rs.getLong("artist_key"), rs.getString("name")));
    }

    // 사용자별 아티스트 점수(반 단위 평균). 리뷰 대상의 iTunes 아티스트로 모음.
    // 아티스트 ID 없는 예전 곡, 삭제·숨김 리뷰, 탈퇴자 리뷰, 여러 아티스트 모음(Various Artists)은 제외.
    // 프로필의 실시간 값과 이웃 목록의 값이 어긋나지 않도록 점수 규칙은 여기에만 둠
    private static String scored(String reviewCondition) {
        return """
                scored AS (
                    SELECT mapped.user_id, mapped.artist_key, AVG(mapped.rating_half) AS score_half,
                           MIN(mapped.artist_name) AS artist_name
                    FROM (
                        SELECT r.user_id, r.rating_half,
                               COALESCE(s.itunes_artist_id, al.itunes_artist_id, ar.itunes_artist_id) AS artist_key,
                               COALESCE(s.artist, al.artist, ar.name) AS artist_name
                        FROM reviews r
                        JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL
                        LEFT JOIN songs s ON s.id = r.song_id
                        LEFT JOIN albums al ON al.id = r.album_id
                        LEFT JOIN artists ar ON ar.id = r.artist_id
                        WHERE r.deleted_at IS NULL %s
                    ) mapped
                    WHERE mapped.artist_key IS NOT NULL
                      AND LOWER(mapped.artist_name) IS DISTINCT FROM 'various artists'
                    GROUP BY mapped.user_id, mapped.artist_key
                )
                """.formatted(reviewCondition);
    }

    private static MapSqlParameterSource pair(long viewerId, long targetId) {
        return new MapSqlParameterSource()
                .addValue("viewerId", viewerId)
                .addValue("targetId", targetId);
    }
}
