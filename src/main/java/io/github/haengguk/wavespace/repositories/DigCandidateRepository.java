package io.github.haengguk.wavespace.repositories;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

// 디깅 세션 후보 조회. 개인별 후보 테이블 없이 요청 때마다 최신 평가·팔로우·리스트 상태로 조립하는 집계라 네이티브 SQL
@Repository
public class DigCandidateRepository {

    // 후보 곡 한 곡. 판본 묶기와 아티스트 한 곡 제한에 쓰는 값만
    public record SongRef(Long songId, String title, String artist, Long itunesArtistId) {
    }

    // 내 시드 아티스트. kind는 RATING·PICK·LISTEN_LATER·DIG_SAVE이고 평가가 아니면 ratingHalf는 null
    public record SeedRow(Long artistId, Long itunesArtistId, String name, String kind, Integer ratingHalf) {
    }

    // 시드와 연결된 비슷한 아티스트. 시드마다 점수 순
    public record LinkRow(Long seedArtistId, Long artistId, Long itunesArtistId, String digStatus) {
    }

    public record DigTrackRow(Long artistId, int position, SongRef song) {
    }

    public record FriendRatingRow(SongRef song, Long userId, String username, int ratingHalf) {
    }

    public record ListNeighborRow(SongRef song, Long listId, String listTitle) {
    }

    public record ChartRow(SongRef song, String genre) {
    }

    // 모든 소스 공통 제외: 내가 리뷰·들은 기록·나중에 듣기를 남긴 곡, 담았거나 평가한 곡, skipSince 이후 넘긴 곡, 내린 곡
    private static final String NOT_JUDGED = """
            song.catalog_status = 'ACTIVE'
            AND NOT EXISTS (SELECT 1 FROM reviews mine WHERE mine.user_id = :userId AND mine.song_id = song.id
                            AND mine.deleted_at IS NULL)
            AND NOT EXISTS (SELECT 1 FROM listens heard WHERE heard.user_id = :userId AND heard.song_id = song.id)
            AND NOT EXISTS (SELECT 1 FROM listen_later saved WHERE saved.user_id = :userId AND saved.song_id = song.id)
            AND NOT EXISTS (SELECT 1 FROM dig_feedback judged WHERE judged.user_id = :userId
                            AND judged.song_id = song.id
                            AND (judged.action <> 'SKIP' OR judged.updated_at >= :skipSince))
            """;
    private static final String SONG_COLUMNS = "song.id AS song_id, song.title, song.artist, song.itunes_artist_id";

    private final NamedParameterJdbcTemplate jdbc;

    public DigCandidateRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // 평가(minRatingHalf 이상) → 대표 픽 → 나중에 듣기·디깅 담기 순으로 아티스트마다 하나만 남기고 최근 순.
    // artists에 없는 아티스트는 제외
    public List<SeedRow> findSeeds(Long userId, int minRatingHalf, int limit) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("minRatingHalf", minRatingHalf)
                .addValue("limit", limit);
        return jdbc.query("""
                SELECT best.artist_id, best.itunes_artist_id, best.name, best.kind, best.rating_half
                FROM (
                    SELECT DISTINCT ON (artist.id) artist.id AS artist_id, artist.itunes_artist_id, artist.name,
                           seed.kind, seed.priority, seed.rating_half, seed.marked_at
                    FROM (
                        SELECT song.itunes_artist_id, 'RATING' AS kind, 1 AS priority, review.rating_half,
                               review.created_at AS marked_at
                        FROM reviews review JOIN songs song ON song.id = review.song_id
                        WHERE review.user_id = :userId AND review.deleted_at IS NULL
                          AND review.rating_half >= :minRatingHalf
                        UNION ALL
                        SELECT album.itunes_artist_id, 'RATING', 1, review.rating_half, review.created_at
                        FROM reviews review JOIN albums album ON album.id = review.album_id
                        WHERE review.user_id = :userId AND review.deleted_at IS NULL
                          AND review.rating_half >= :minRatingHalf
                        UNION ALL
                        SELECT reviewed.itunes_artist_id, 'RATING', 1, review.rating_half, review.created_at
                        FROM reviews review JOIN artists reviewed ON reviewed.id = review.artist_id
                        WHERE review.user_id = :userId AND review.deleted_at IS NULL
                          AND review.rating_half >= :minRatingHalf
                        UNION ALL
                        SELECT song.itunes_artist_id, 'PICK', 2, NULL, pick.created_at
                        FROM profile_picks pick JOIN songs song ON song.id = pick.song_id
                        WHERE pick.user_id = :userId
                        UNION ALL
                        SELECT album.itunes_artist_id, 'PICK', 2, NULL, pick.created_at
                        FROM profile_picks pick JOIN albums album ON album.id = pick.album_id
                        WHERE pick.user_id = :userId
                        UNION ALL
                        SELECT song.itunes_artist_id, 'LISTEN_LATER', 3, NULL, saved.created_at
                        FROM listen_later saved JOIN songs song ON song.id = saved.song_id
                        WHERE saved.user_id = :userId
                        UNION ALL
                        SELECT album.itunes_artist_id, 'LISTEN_LATER', 3, NULL, saved.created_at
                        FROM listen_later saved JOIN albums album ON album.id = saved.album_id
                        WHERE saved.user_id = :userId
                        UNION ALL
                        SELECT saved_artist.itunes_artist_id, 'LISTEN_LATER', 3, NULL, saved.created_at
                        FROM listen_later saved JOIN artists saved_artist ON saved_artist.id = saved.artist_id
                        WHERE saved.user_id = :userId
                        UNION ALL
                        SELECT song.itunes_artist_id, 'DIG_SAVE', 3, NULL, judged.updated_at
                        FROM dig_feedback judged JOIN songs song ON song.id = judged.song_id
                        WHERE judged.user_id = :userId AND judged.action = 'SAVE'
                    ) seed
                    JOIN artists artist ON artist.itunes_artist_id = seed.itunes_artist_id
                    ORDER BY artist.id, seed.priority, seed.marked_at DESC
                ) best
                ORDER BY best.priority, best.marked_at DESC, best.artist_id
                LIMIT :limit
                """, params, (rs, row) -> new SeedRow(rs.getLong("artist_id"), rs.getLong("itunes_artist_id"),
                rs.getString("name"), rs.getString("kind"), (Integer) rs.getObject("rating_half")));
    }

    // 내가 아는 아티스트: 곡·앨범·아티스트 리뷰, 들은 기록, 나중에 듣기, 디깅 담기, 프로필 픽 중 하나라도 남긴 아티스트
    public Set<Long> findKnownItunesArtistIds(Long userId) {
        List<Long> ids = jdbc.queryForList("""
                SELECT song.itunes_artist_id FROM reviews review JOIN songs song ON song.id = review.song_id
                WHERE review.user_id = :userId AND review.deleted_at IS NULL
                UNION
                SELECT album.itunes_artist_id FROM reviews review JOIN albums album ON album.id = review.album_id
                WHERE review.user_id = :userId AND review.deleted_at IS NULL
                UNION
                SELECT artist.itunes_artist_id FROM reviews review JOIN artists artist ON artist.id = review.artist_id
                WHERE review.user_id = :userId AND review.deleted_at IS NULL
                UNION
                SELECT song.itunes_artist_id FROM listens heard JOIN songs song ON song.id = heard.song_id
                WHERE heard.user_id = :userId
                UNION
                SELECT album.itunes_artist_id FROM listens heard JOIN albums album ON album.id = heard.album_id
                WHERE heard.user_id = :userId
                UNION
                SELECT song.itunes_artist_id FROM listen_later saved JOIN songs song ON song.id = saved.song_id
                WHERE saved.user_id = :userId
                UNION
                SELECT album.itunes_artist_id FROM listen_later saved JOIN albums album ON album.id = saved.album_id
                WHERE saved.user_id = :userId
                UNION
                SELECT artist.itunes_artist_id FROM listen_later saved JOIN artists artist ON artist.id = saved.artist_id
                WHERE saved.user_id = :userId
                UNION
                SELECT song.itunes_artist_id FROM dig_feedback judged JOIN songs song ON song.id = judged.song_id
                WHERE judged.user_id = :userId AND judged.action = 'SAVE'
                UNION
                SELECT song.itunes_artist_id FROM profile_picks pick JOIN songs song ON song.id = pick.song_id
                WHERE pick.user_id = :userId
                UNION
                SELECT album.itunes_artist_id FROM profile_picks pick JOIN albums album ON album.id = pick.album_id
                WHERE pick.user_id = :userId
                """, new MapSqlParameterSource("userId", userId), Long.class);
        Set<Long> known = new HashSet<>(ids);
        known.remove(null);
        return known;
    }

    // 시드마다 점수 순 perSeed명까지. 시드 자신으로 이어진 연결은 제외
    public List<LinkRow> findLinks(Collection<Long> seedArtistIds, int perSeed) {
        if (seedArtistIds.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("seedIds", seedArtistIds)
                .addValue("perSeed", perSeed);
        return jdbc.query("""
                SELECT ranked.seed_artist_id, ranked.artist_id, artist.itunes_artist_id, artist.dig_status
                FROM (
                    SELECT link.artist_id AS seed_artist_id, link.similar_artist_id AS artist_id, link.position,
                           ROW_NUMBER() OVER (PARTITION BY link.artist_id ORDER BY link.position) AS rank
                    FROM artist_similars link
                    WHERE link.artist_id IN (:seedIds) AND link.similar_artist_id IS NOT NULL
                      AND link.similar_artist_id <> link.artist_id
                ) ranked
                JOIN artists artist ON artist.id = ranked.artist_id
                WHERE ranked.rank <= :perSeed
                ORDER BY ranked.seed_artist_id, ranked.position
                """, params, (rs, row) -> new LinkRow(rs.getLong("seed_artist_id"), rs.getLong("artist_id"),
                rs.getLong("itunes_artist_id"), rs.getString("dig_status")));
    }

    public List<DigTrackRow> findDigTracks(Collection<Long> artistIds, Long userId, LocalDateTime skipSince) {
        if (artistIds.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource params = judged(userId, skipSince).addValue("artistIds", artistIds);
        return jdbc.query("SELECT track.artist_id, track.position, " + SONG_COLUMNS + """

                FROM artist_dig_tracks track
                JOIN songs song ON song.id = track.song_id
                WHERE track.artist_id IN (:artistIds) AND
                """ + NOT_JUDGED + """
                ORDER BY track.artist_id, track.position
                """, params, (rs, row) -> new DigTrackRow(rs.getLong("artist_id"), rs.getInt("position"), song(rs)));
    }

    // 내가 팔로우한 사람이 since 이후 높게 평가한 곡. 탈퇴한 사람은 제외. 곡마다 묶는 일은 호출자 몫
    public List<FriendRatingRow> findFriendRatings(Long userId, int minRatingHalf, LocalDateTime since,
            LocalDateTime skipSince, int limit) {
        MapSqlParameterSource params = judged(userId, skipSince)
                .addValue("minRatingHalf", minRatingHalf)
                .addValue("since", Timestamp.valueOf(since))
                .addValue("limit", limit);
        return jdbc.query("SELECT review.user_id, friend.username, review.rating_half, " + SONG_COLUMNS + """

                FROM reviews review
                JOIN follows follow ON follow.followee_id = review.user_id AND follow.follower_id = :userId
                JOIN users friend ON friend.id = review.user_id AND friend.deleted_at IS NULL
                JOIN songs song ON song.id = review.song_id
                WHERE review.deleted_at IS NULL AND review.rating_half >= :minRatingHalf
                  AND review.created_at >= :since AND
                """ + NOT_JUDGED + """
                ORDER BY review.created_at DESC, review.id DESC
                LIMIT :limit
                """, params, (rs, row) -> new FriendRatingRow(song(rs), rs.getLong("user_id"),
                rs.getString("username"), rs.getInt("rating_half")));
    }

    // 내가 높게 평가했거나 좋아요한 곡이 담긴 남의 공개 리스트의 다른 곡. 곡마다 좋아요가 많은 리스트 하나
    public List<ListNeighborRow> findListNeighbors(Long userId, int minRatingHalf, LocalDateTime skipSince,
            int limit) {
        MapSqlParameterSource params = judged(userId, skipSince)
                .addValue("minRatingHalf", minRatingHalf)
                .addValue("limit", limit);
        return jdbc.query("""
                WITH anchor AS (
                    SELECT review.song_id FROM reviews review
                    WHERE review.user_id = :userId AND review.deleted_at IS NULL AND review.song_id IS NOT NULL
                      AND review.rating_half >= :minRatingHalf
                    UNION
                    SELECT liked.song_id FROM song_likes liked
                    WHERE liked.user_id = :userId AND liked.song_id IS NOT NULL
                )
                SELECT DISTINCT ON (item.song_id) list.id AS list_id, list.title AS list_title,
                """ + SONG_COLUMNS + """

                FROM list_items anchor_item
                JOIN anchor ON anchor.song_id = anchor_item.song_id
                JOIN lists list ON list.id = anchor_item.list_id AND list.is_private = FALSE
                     AND list.deleted_at IS NULL AND list.user_id <> :userId
                JOIN list_items item ON item.list_id = list.id AND item.song_id IS NOT NULL
                     AND item.song_id <> anchor_item.song_id
                JOIN songs song ON song.id = item.song_id
                WHERE
                """ + NOT_JUDGED + """
                ORDER BY item.song_id, list.like_count DESC, list.id
                LIMIT :limit
                """, params, (rs, row) -> new ListNeighborRow(song(rs), rs.getLong("list_id"),
                rs.getString("list_title")));
    }

    // 곡 차트(KR·US)에 있는 곡. lowerGenres가 비어 있지 않으면 그 장르(소문자 iTunes 장르명)만
    public List<ChartRow> findChartSongs(Long userId, Collection<String> lowerGenres, LocalDateTime skipSince,
            int limit) {
        MapSqlParameterSource params = judged(userId, skipSince)
                .addValue("genres", lowerGenres.isEmpty() ? List.of("") : lowerGenres)
                .addValue("anyGenre", lowerGenres.isEmpty())
                .addValue("limit", limit);
        return jdbc.query("SELECT DISTINCT ON (song.id) song.genre, " + SONG_COLUMNS + """

                FROM chart_entries entry
                JOIN songs song ON song.id = entry.song_id
                WHERE entry.chart_type = 'SONGS'
                  AND (:anyGenre OR LOWER(song.genre) IN (:genres)) AND
                """ + NOT_JUDGED + """
                ORDER BY song.id, entry.rank
                LIMIT :limit
                """, params, (rs, row) -> new ChartRow(song(rs), rs.getString("genre")));
    }

    public List<String> findPreferredGenres(Long userId) {
        return jdbc.queryForList("SELECT genre FROM user_preferred_genres WHERE user_id = :userId ORDER BY genre",
                new MapSqlParameterSource("userId", userId), String.class);
    }

    // 판본만 다른 같은 곡까지 거르기 위한 이미 판단한 곡 목록. NOT_JUDGED의 곡 단위 제외와 같은 기준
    public List<SongRef> findJudgedSongs(Long userId, LocalDateTime skipSince) {
        return jdbc.query("SELECT " + SONG_COLUMNS + """

                FROM songs song
                WHERE song.id IN (
                    SELECT mine.song_id FROM reviews mine
                    WHERE mine.user_id = :userId AND mine.deleted_at IS NULL AND mine.song_id IS NOT NULL
                    UNION
                    SELECT heard.song_id FROM listens heard WHERE heard.user_id = :userId AND heard.song_id IS NOT NULL
                    UNION
                    SELECT saved.song_id FROM listen_later saved
                    WHERE saved.user_id = :userId AND saved.song_id IS NOT NULL
                    UNION
                    SELECT judged.song_id FROM dig_feedback judged
                    WHERE judged.user_id = :userId AND (judged.action <> 'SKIP' OR judged.updated_at >= :skipSince))
                """, judged(userId, skipSince), (rs, row) -> song(rs));
    }

    private static MapSqlParameterSource judged(Long userId, LocalDateTime skipSince) {
        return new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("skipSince", Timestamp.valueOf(skipSince));
    }

    private static SongRef song(ResultSet rs) throws SQLException {
        return new SongRef(rs.getLong("song_id"), rs.getString("title"), rs.getString("artist"),
                (Long) rs.getObject("itunes_artist_id"));
    }
}
