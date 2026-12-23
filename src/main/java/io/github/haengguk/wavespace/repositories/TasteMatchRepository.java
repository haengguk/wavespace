package io.github.haengguk.wavespace.repositories;

import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// 취향 일치 재료 조회와 취향 이웃 저장. 곡·앨범·아티스트 리뷰를 사용자별 아티스트 점수로 모으는 집계라 네이티브 SQL
@Repository
public class TasteMatchRepository {

    // overlapCount는 두 사람 모두 점수가 있는 아티스트 수, gapHalf는 그 점수 차(반 단위) 평균. 겹침이 없으면 gapHalf는 null
    public record PairStats(int overlapCount, BigDecimal gapHalf) {
    }

    public record SharedArtistRow(long itunesArtistId, String name) {
    }

    // 전체 계산의 한 쌍. userId가 작은 번호
    public record PairRow(long userId, long neighborId, int overlapCount, BigDecimal gapHalf) {
    }

    public record NeighborMatch(long neighborId, int matchPercent) {
    }

    // 저장할 한 쌍. 줄은 양방향 두 줄로 들어감
    public record NeighborPair(long userId, long neighborId, int overlapCount, BigDecimal gapHalf, int matchPercent,
            BigDecimal rankScore) {
    }

    private static final String PAIR_SCORED = scored("AND r.user_id IN (:viewerId, :targetId)");
    private static final String ALL_SCORED = scored("");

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

    // 모든 사용자 쌍의 겹침과 별점 차. 프로필과 같은 점수 규칙·같은 집계식이라 같은 쌍이면 같은 값
    public List<PairRow> findAllPairs(int minOverlap) {
        return jdbc.query("WITH " + ALL_SCORED + """
                SELECT mine.user_id, theirs.user_id AS neighbor_id, COUNT(*) AS overlap_count,
                       AVG(ABS(mine.score_half - theirs.score_half)) AS gap_half
                FROM scored mine
                JOIN scored theirs ON theirs.artist_key = mine.artist_key AND theirs.user_id > mine.user_id
                GROUP BY mine.user_id, theirs.user_id
                HAVING COUNT(*) >= :minOverlap
                """, new MapSqlParameterSource("minOverlap", minOverlap),
                (rs, row) -> new PairRow(rs.getLong("user_id"), rs.getLong("neighbor_id"), rs.getInt("overlap_count"),
                        rs.getBigDecimal("gap_half")));
    }

    // 아티스트 점수가 하나라도 있는 사용자 수. 실행 기록용
    public int countScoredUsers() {
        Integer count = jdbc.queryForObject("WITH " + ALL_SCORED + "SELECT COUNT(DISTINCT user_id) FROM scored",
                new MapSqlParameterSource(), Integer.class);
        return count == null ? 0 : count;
    }

    // 다른 전체 계산·탈퇴 정리의 쓰기만 기다리게 하고 읽기는 막지 않는 표 잠금. 트랜잭션 끝까지 유지
    public void lockNeighborsForRebuild() {
        jdbc.getJdbcTemplate().execute("LOCK TABLE taste_neighbors IN SHARE ROW EXCLUSIVE MODE");
    }

    public int deleteAllNeighbors() {
        return jdbc.update("DELETE FROM taste_neighbors", new MapSqlParameterSource());
    }

    // 쌍마다 나 → 상대, 상대 → 나 두 줄
    public void insertNeighbors(List<NeighborPair> pairs, LocalDateTime calculatedAt) {
        Timestamp at = Timestamp.valueOf(calculatedAt);
        SqlParameterSource[] rows = pairs.stream()
                .flatMap(pair -> List.of(
                        neighborRow(pair.userId(), pair.neighborId(), pair, at),
                        neighborRow(pair.neighborId(), pair.userId(), pair, at)).stream())
                .toArray(SqlParameterSource[]::new);
        jdbc.batchUpdate("""
                INSERT INTO taste_neighbors (user_id, neighbor_id, overlap_count, gap_half, match_percent, rank_score,
                                             calculated_at)
                VALUES (:userId, :neighborId, :overlapCount, :gapHalf, :matchPercent, :rankScore, :calculatedAt)
                """, rows);
    }

    // 목록 한 페이지에서 내 이웃인 회원의 퍼센트. 이웃이 아니면 결과에 없음
    public Map<Long, Integer> findMatchPercents(long viewerId, Collection<Long> neighborIds) {
        if (neighborIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, Integer> percents = new HashMap<>();
        jdbc.query("""
                SELECT neighbor_id, match_percent FROM taste_neighbors
                WHERE user_id = :viewerId AND neighbor_id IN (:neighborIds)
                """, new MapSqlParameterSource("viewerId", viewerId).addValue("neighborIds", neighborIds),
                (RowCallbackHandler) rs -> percents.put(rs.getLong("neighbor_id"), rs.getInt("match_percent")));
        return percents;
    }

    // 추천 사용자 맨 앞에 둘 이웃. 팔로우하지 않았고 탈퇴하지 않은 사람을 가까운 순으로
    public List<NeighborMatch> findSuggestedNeighbors(long viewerId, int minPercent, int limit) {
        return jdbc.query("""
                SELECT tn.neighbor_id, tn.match_percent
                FROM taste_neighbors tn
                JOIN users u ON u.id = tn.neighbor_id AND u.deleted_at IS NULL AND u.role = 'USER'
                WHERE tn.user_id = :viewerId AND tn.match_percent >= :minPercent
                  AND NOT EXISTS (SELECT 1 FROM follows f
                                  WHERE f.follower_id = :viewerId AND f.followee_id = tn.neighbor_id)
                ORDER BY tn.rank_score DESC, tn.neighbor_id
                LIMIT :limit
                """, new MapSqlParameterSource("viewerId", viewerId)
                        .addValue("minPercent", minPercent)
                        .addValue("limit", limit),
                (rs, row) -> new NeighborMatch(rs.getLong("neighbor_id"), rs.getInt("match_percent")));
    }

    // 지금 내 이웃이고 일치가 minPercent 이상인지. 디깅 판단의 출처 확인용
    public boolean isNeighbor(long userId, long neighborId, int minPercent) {
        Boolean found = jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM taste_neighbors tn
                    JOIN users neighbor ON neighbor.id = tn.neighbor_id AND neighbor.deleted_at IS NULL
                         AND neighbor.role = 'USER'
                    WHERE tn.user_id = :userId AND tn.neighbor_id = :neighborId AND tn.match_percent >= :minPercent)
                """, new MapSqlParameterSource("userId", userId)
                        .addValue("neighborId", neighborId)
                        .addValue("minPercent", minPercent), Boolean.class);
        return Boolean.TRUE.equals(found);
    }

    // 탈퇴한 사용자가 낀 줄을 양쪽 모두. 쌍마다 두 줄이라 내 줄의 상대 번호로 반대쪽 줄을 기본 키로 찾음
    public int deleteNeighborsOf(long userId) {
        MapSqlParameterSource params = new MapSqlParameterSource("userId", userId);
        int reverse = jdbc.update("""
                DELETE FROM taste_neighbors theirs
                USING taste_neighbors mine
                WHERE mine.user_id = :userId AND theirs.user_id = mine.neighbor_id AND theirs.neighbor_id = :userId
                """, params);
        return reverse + jdbc.update("DELETE FROM taste_neighbors WHERE user_id = :userId", params);
    }

    // 사용자별 아티스트 점수(반 단위 평균). 리뷰 대상의 iTunes 아티스트로 모음.
    // 아티스트 ID 없는 예전 곡, 삭제·숨김 리뷰, 탈퇴자·운영자 리뷰, 여러 아티스트 모음(Various Artists)은 제외.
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
                        JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL AND u.role = 'USER'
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

    private static MapSqlParameterSource neighborRow(long userId, long neighborId, NeighborPair pair, Timestamp at) {
        return new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("neighborId", neighborId)
                .addValue("overlapCount", pair.overlapCount())
                .addValue("gapHalf", pair.gapHalf())
                .addValue("matchPercent", pair.matchPercent())
                .addValue("rankScore", pair.rankScore())
                .addValue("calculatedAt", at);
    }

    private static MapSqlParameterSource pair(long viewerId, long targetId) {
        return new MapSqlParameterSource()
                .addValue("viewerId", viewerId)
                .addValue("targetId", targetId);
    }
}
