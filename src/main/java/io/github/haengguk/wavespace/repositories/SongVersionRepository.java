package io.github.haengguk.wavespace.repositories;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

// 같은 곡의 다른 판 묶음. 곡 엔티티로 고치면 잠그기 전에 읽은 평가 수까지 함께 저장될 수 있어 필요한 열만 SQL로 갱신
@Repository
public class SongVersionRepository {

    // releaseYear가 0이면 발매 연도를 모르는 곡. groupId는 묶음의 기준 곡 번호이고 혼자인 곡은 null
    public record SongVersion(long id, Long itunesTrackId, long itunesArtistId, String title, int durationMs,
            int releaseYear, Long groupId) {
    }

    private static final String COMPARABLE = """
            SELECT id, itunes_track_id, itunes_artist_id, title, duration_ms, release_year, version_group_id
            FROM songs
            WHERE itunes_artist_id IS NOT NULL AND duration_ms IS NOT NULL
              AND (version_group_id IS NULL OR version_group_id = id)
            """;
    private static final RowMapper<SongVersion> VERSION = (rs, row) -> new SongVersion(rs.getLong("id"),
            rs.getObject("itunes_track_id", Long.class), rs.getLong("itunes_artist_id"), rs.getString("title"),
            rs.getInt("duration_ms"), rs.getInt("release_year"), rs.getObject("version_group_id", Long.class));

    private final NamedParameterJdbcTemplate jdbc;

    public SongVersionRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // 비교 상대가 되는 곡. 기준 곡과 혼자인 곡만
    public List<SongVersion> findComparable() {
        return jdbc.query(COMPARABLE, VERSION);
    }

    public List<SongVersion> findComparableByArtists(Collection<Long> itunesArtistIds) {
        return itunesArtistIds.isEmpty() ? List.of()
                : jdbc.query(COMPARABLE + " AND itunes_artist_id IN (:artistIds)",
                        new MapSqlParameterSource("artistIds", itunesArtistIds), VERSION);
    }

    // 이 곡들과, 같은 묶음에 있는 모든 판의 번호. 번호 순
    public List<Long> findVersionIds(Collection<Long> songIds) {
        return jdbc.queryForList("""
                SELECT id FROM songs WHERE id IN (:songIds)
                UNION
                SELECT version.id FROM songs song
                JOIN songs version ON version.version_group_id = song.version_group_id
                WHERE song.id IN (:songIds)
                ORDER BY id
                """, new MapSqlParameterSource("songIds", songIds), Long.class);
    }

    // 재검증(findByItunesTrackIdInForUpdate)과 같은 번호 순서
    public void lock(Collection<Long> songIds) {
        jdbc.queryForList("SELECT id FROM songs WHERE id IN (:songIds) ORDER BY id FOR UPDATE",
                new MapSqlParameterSource("songIds", songIds), Long.class);
    }

    public Long findGroupId(long songId) {
        return jdbc.queryForObject("SELECT version_group_id FROM songs WHERE id = :songId",
                new MapSqlParameterSource("songId", songId), Long.class);
    }

    // 묶을 두 쪽에 모두 평가를 남긴 사람이 있는지. 묶으면 한 사람의 평가가 둘이 됨
    public boolean isRatedTwiceBySomeone(Collection<Long> versionIds) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM reviews
                               WHERE song_id IN (:versionIds) AND user_id IS NOT NULL AND deleted_at IS NULL
                               GROUP BY user_id HAVING COUNT(*) > 1)
                """, new MapSqlParameterSource("versionIds", versionIds), Boolean.class));
    }

    public void group(long baseId, Collection<Long> versionIds) {
        jdbc.update("UPDATE songs SET version_group_id = :baseId WHERE id IN (:versionIds)",
                new MapSqlParameterSource("baseId", baseId).addValue("versionIds", versionIds));
    }

    public void saveStats(Collection<Long> versionIds, long reviewCount, double averageRating) {
        jdbc.update("""
                UPDATE songs SET review_count = :reviewCount, average_rating = :averageRating
                WHERE id IN (:versionIds)
                """, new MapSqlParameterSource("versionIds", versionIds)
                .addValue("reviewCount", reviewCount)
                .addValue("averageRating", averageRating));
    }
}
