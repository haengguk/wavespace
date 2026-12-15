package io.github.haengguk.wavespace.repositories;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Date;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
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

    // 디깅에서 담은 아티스트. recentSongs는 최근 기간 안에 담은 곡 수.
    // hasOwnTracks는 본인 대표곡, hasSimilarTracks는 이어진 상위 아티스트의 대표곡 가운데 아직 카드로 낼 곡이 있는지
    public record SavedSeedRow(Long artistId, Long itunesArtistId, String name, int recentSongs, boolean hasOwnTracks,
            boolean hasSimilarTracks) {
    }

    // 시드와 연결된 비슷한 아티스트. rank는 시드마다 점수 순으로 1부터
    public record LinkRow(Long seedArtistId, Long artistId, Long itunesArtistId, String digStatus, int rank) {
    }

    public record DigTrackRow(Long artistId, int position, SongRef song) {
    }

    public record FriendRatingRow(SongRef song, Long userId, String username, int ratingHalf) {
    }

    public record NeighborRatingRow(SongRef song, Long userId, String username, int ratingHalf, int matchPercent) {
    }

    public record ListNeighborRow(SongRef song, Long listId, String listTitle) {
    }

    public record ChartRow(SongRef song, String genre) {
    }

    // 시드와 같은 레이블·유통사 아티스트. kind는 LABEL·DISTRIBUTOR이고 labelName은 시드 쪽 표기
    public record LabelMateRow(Long artistId, Long itunesArtistId, String digStatus, String labelName, String kind) {
    }

    // fans는 시드를 높게 평가하고 이 곡도 높게 평가한 사람 수
    public record FanRatingRow(SongRef song, int fans) {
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
    // 내가 좋아한다고 남긴 아티스트: 높은 평가, 대표 픽, 나중에 듣기, 디깅 담기. 시드 고르기와 쉬는 아티스트 거르기가 함께 써서
    // 한쪽만 바뀌지 않게 함. priority는 시드로 고르는 순서
    private static final String LIKED_ARTISTS = """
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
            """;
    // 내가 아는 아티스트: 곡·앨범·아티스트 리뷰, 들은 기록, 나중에 듣기, 디깅 담기, 프로필 픽 중 하나라도 남긴 아티스트
    private static final String KNOWN_ARTISTS = """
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
            """;
    private static final String SONG_COLUMNS = "song.id AS song_id, song.title, song.artist, song.itunes_artist_id";
    // 국내 레이블: 한글 표기이거나 국내 아티스트로 보는 레이블·유통사(정규화 이름)
    private static final String DOMESTIC_LABEL =
            "(label.name ~ '[가-힣]' OR label.normalized IN (:domesticLabels))";
    // 국내 곡: 한국 장르(K-Pop·Korean …·한국 …), 한글 제목·아티스트 표기, 국내 레이블을 쓰는 아티스트의 곡
    private static final String DOMESTIC_SONG = """
            (LOWER(song.genre) IN ('k-pop', '케이팝') OR LOWER(song.genre) LIKE 'korean %' OR song.genre LIKE '한국 %'
             OR song.title ~ '[가-힣]' OR song.artist ~ '[가-힣]'
             OR EXISTS (SELECT 1 FROM artists owner JOIN artist_labels label ON label.artist_id = owner.id
                        WHERE owner.itunes_artist_id = song.itunes_artist_id AND\s""" + DOMESTIC_LABEL + "))";

    private final NamedParameterJdbcTemplate jdbc;

    public DigCandidateRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // 평가(minRatingHalf 이상) → 대표 픽 → 나중에 듣기·디깅 담기 순으로 아티스트마다 하나만 남기고 최근 순.
    // includeSaved가 false면 디깅 담기는 빼고 고름. artists에 없는 아티스트는 제외
    public List<SeedRow> findSeeds(Long userId, int minRatingHalf, boolean includeSaved, int limit) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("minRatingHalf", minRatingHalf)
                .addValue("includeSaved", includeSaved)
                .addValue("limit", limit);
        return jdbc.query("""
                SELECT best.artist_id, best.itunes_artist_id, best.name, best.kind, best.rating_half
                FROM (
                    SELECT DISTINCT ON (artist.id) artist.id AS artist_id, artist.itunes_artist_id, artist.name,
                           seed.kind, seed.priority, seed.rating_half, seed.marked_at
                    FROM (
                """ + LIKED_ARTISTS + """
                    ) seed
                    JOIN artists artist ON artist.itunes_artist_id = seed.itunes_artist_id
                    WHERE :includeSaved OR seed.kind <> 'DIG_SAVE'
                    ORDER BY artist.id, seed.priority, seed.marked_at DESC
                ) best
                ORDER BY best.priority, best.marked_at DESC, best.artist_id
                LIMIT :limit
                """, params, (rs, row) -> new SeedRow(rs.getLong("artist_id"), rs.getLong("itunes_artist_id"),
                rs.getString("name"), rs.getString("kind"), (Integer) rs.getObject("rating_half")));
    }

    // 디깅에서 담은 아티스트를 마지막으로 담은 순으로. recentSongs는 repeatSince 이후 담은 곡 수.
    // 상위 perSeed명, 자기 자신·아는 아티스트·판단한 곡 제외는 카드 후보를 찾을 때와 같은 조건.
    // 다르면 카드를 낼 수 없는 아티스트가 시드 자리를 차지함
    public List<SavedSeedRow> findSavedSeeds(Long userId, LocalDateTime repeatSince, LocalDateTime skipSince,
            int perSeed) {
        MapSqlParameterSource params = judged(userId, skipSince)
                .addValue("repeatSince", Timestamp.valueOf(repeatSince))
                .addValue("perSeed", perSeed);
        return jdbc.query("""
                WITH known AS MATERIALIZED (
                """ + KNOWN_ARTISTS + """
                )
                SELECT artist.id AS artist_id, artist.itunes_artist_id, artist.name, saved.recent_songs,
                       EXISTS (
                           SELECT 1
                           FROM artist_dig_tracks track
                           JOIN songs song ON song.id = track.song_id
                           WHERE track.artist_id = artist.id AND
                """ + NOT_JUDGED + """
                       ) AS has_own_tracks,
                       EXISTS (
                           SELECT 1
                           FROM (
                               SELECT link.similar_artist_id
                               FROM artist_similars link
                               WHERE link.artist_id = artist.id AND link.similar_artist_id IS NOT NULL
                                 AND link.similar_artist_id <> link.artist_id
                               ORDER BY link.position
                               LIMIT :perSeed
                           ) top
                           JOIN artists similar_artist ON similar_artist.id = top.similar_artist_id
                           JOIN artist_dig_tracks track ON track.artist_id = similar_artist.id
                           JOIN songs song ON song.id = track.song_id
                           WHERE NOT EXISTS (SELECT 1 FROM known
                                             WHERE known.itunes_artist_id = similar_artist.itunes_artist_id) AND
                """ + NOT_JUDGED + """
                       ) AS has_similar_tracks
                FROM (
                    SELECT song.itunes_artist_id,
                           COUNT(*) FILTER (WHERE judged.updated_at >= :repeatSince) AS recent_songs,
                           MAX(judged.updated_at) AS last_saved_at
                    FROM dig_feedback judged
                    JOIN songs song ON song.id = judged.song_id
                    WHERE judged.user_id = :userId AND judged.action = 'SAVE' AND song.itunes_artist_id IS NOT NULL
                    GROUP BY song.itunes_artist_id
                ) saved
                JOIN artists artist ON artist.itunes_artist_id = saved.itunes_artist_id
                ORDER BY saved.last_saved_at DESC, artist.id
                """, params, (rs, row) -> new SavedSeedRow(rs.getLong("artist_id"), rs.getLong("itunes_artist_id"),
                rs.getString("name"), rs.getInt("recent_songs"), rs.getBoolean("has_own_tracks"),
                rs.getBoolean("has_similar_tracks")));
    }

    // 거듭 넘겨 잠시 쉬게 할 아티스트. windowSince 이후 서로 다른 곡을 minSkips곡 이상 넘겼고 마지막으로 넘긴 때가 restSince 이후.
    // 좋아한다고 남긴 아티스트는 제외. 담은 곡 목록에서 뺀 곡은 출처가 비어 있어 넘긴 곡으로 세지 않음
    public Set<Long> findRestingItunesArtistIds(Long userId, int minRatingHalf, int minSkips,
            LocalDateTime windowSince, LocalDateTime restSince) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("minRatingHalf", minRatingHalf)
                .addValue("minSkips", minSkips)
                .addValue("windowSince", Timestamp.valueOf(windowSince))
                .addValue("restSince", Timestamp.valueOf(restSince));
        return new HashSet<>(jdbc.queryForList("""
                SELECT skipped.itunes_artist_id
                FROM (
                    SELECT song.itunes_artist_id
                    FROM dig_feedback judged
                    JOIN songs song ON song.id = judged.song_id
                    WHERE judged.user_id = :userId AND judged.action = 'SKIP' AND judged.source IS NOT NULL
                      AND judged.updated_at >= :windowSince AND song.itunes_artist_id IS NOT NULL
                    GROUP BY song.itunes_artist_id
                    HAVING COUNT(*) >= :minSkips AND MAX(judged.updated_at) >= :restSince
                ) skipped
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM (
                """ + LIKED_ARTISTS + """
                    ) liked
                    WHERE liked.itunes_artist_id = skipped.itunes_artist_id
                )
                """, params, Long.class));
    }

    public Set<Long> findKnownItunesArtistIds(Long userId) {
        List<Long> ids = jdbc.queryForList(KNOWN_ARTISTS, new MapSqlParameterSource("userId", userId), Long.class);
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
                SELECT ranked.seed_artist_id, ranked.artist_id, ranked.rank, artist.itunes_artist_id, artist.dig_status
                FROM (
                    SELECT link.artist_id AS seed_artist_id, link.similar_artist_id AS artist_id,
                           ROW_NUMBER() OVER (PARTITION BY link.artist_id ORDER BY link.position) AS rank
                    FROM artist_similars link
                    WHERE link.artist_id IN (:seedIds) AND link.similar_artist_id IS NOT NULL
                      AND link.similar_artist_id <> link.artist_id
                ) ranked
                JOIN artists artist ON artist.id = ranked.artist_id
                WHERE ranked.rank <= :perSeed
                ORDER BY ranked.seed_artist_id, ranked.rank
                """, params, (rs, row) -> new LinkRow(rs.getLong("seed_artist_id"), rs.getLong("artist_id"),
                rs.getLong("itunes_artist_id"), rs.getString("dig_status"), rs.getInt("rank")));
    }

    // 시드를 자기 비슷한 아티스트로 둔 아티스트(역방향). 시드의 MBID로 적혔지만 아직 연결되지 않은 줄도 포함. 점수 순
    public List<LinkRow> findReverseLinks(Long seedArtistId, String seedMbid, int limit) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("seedId", seedArtistId)
                .addValue("seedMbid", seedMbid == null ? "" : seedMbid)
                .addValue("limit", limit);
        return jdbc.query("""
                SELECT reverse.artist_id, artist.itunes_artist_id, artist.dig_status
                FROM (
                    SELECT link.artist_id, MAX(link.score) AS score
                    FROM artist_similars link
                    WHERE (link.similar_artist_id = :seedId OR link.similar_mbid = :seedMbid)
                      AND link.artist_id <> :seedId
                    GROUP BY link.artist_id
                ) reverse
                JOIN artists artist ON artist.id = reverse.artist_id
                ORDER BY reverse.score DESC, reverse.artist_id
                LIMIT :limit
                """, params, (rs, row) -> new LinkRow(seedArtistId, rs.getLong("artist_id"),
                rs.getLong("itunes_artist_id"), rs.getString("dig_status"), row + 1));
    }

    // 시드와 같은 레이블(자체 발매는 수집 때 제외)이나 허용한 유통사를 쓰는 아티스트. 아티스트마다 가장 가까운 이름 하나.
    // 레이블이 유통사보다 먼저이고, 쓰는 아티스트가 적은(작은) 레이블부터. 같은 순위 안에서는 salt로 날마다 다르게.
    // 레이블 칸에 적혀도 큰 유통사(largeDistributors)는 장르가 섞여 허용한 유통사가 아니면 쓰지 않음
    public List<LabelMateRow> findLabelMates(Long seedArtistId, Collection<String> distributors,
            Collection<String> largeDistributors, String salt, int limit) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("seedId", seedArtistId)
                .addValue("distributors", orBlank(distributors))
                .addValue("largeDistributors", orBlank(largeDistributors))
                .addValue("salt", salt)
                .addValue("limit", limit);
        return jdbc.query("""
                WITH seed_labels AS (
                    SELECT label.kind, label.normalized, label.name
                    FROM artist_labels label
                    WHERE label.artist_id = :seedId
                      AND ((label.kind = 'LABEL' AND label.normalized NOT IN (:largeDistributors))
                           OR label.normalized IN (:distributors))
                ), sizes AS (
                    SELECT shared.kind, shared.normalized, COUNT(*) AS artists
                    FROM artist_labels shared
                    JOIN seed_labels seed ON seed.kind = shared.kind AND seed.normalized = shared.normalized
                    GROUP BY shared.kind, shared.normalized
                )
                SELECT best.artist_id, best.itunes_artist_id, best.dig_status, best.label_name, best.kind
                FROM (
                    SELECT DISTINCT ON (artist.id) artist.id AS artist_id, artist.itunes_artist_id, artist.dig_status,
                           seed.name AS label_name, seed.kind,
                           CASE WHEN seed.kind = 'LABEL' THEN 0 ELSE 1 END AS kind_rank, sizes.artists
                    FROM artist_labels mate
                    JOIN seed_labels seed ON seed.kind = mate.kind AND seed.normalized = mate.normalized
                    JOIN sizes ON sizes.kind = seed.kind AND sizes.normalized = seed.normalized
                    JOIN artists artist ON artist.id = mate.artist_id
                    WHERE mate.artist_id <> :seedId
                    ORDER BY artist.id, kind_rank, sizes.artists
                ) best
                ORDER BY best.kind_rank, best.artists, MD5(best.artist_id || :salt)
                LIMIT :limit
                """, params, (rs, row) -> new LabelMateRow(rs.getLong("artist_id"), rs.getLong("itunes_artist_id"),
                rs.getString("dig_status"), rs.getString("label_name"), rs.getString("kind")));
    }

    // 주어진 아티스트 가운데 국내 아티스트. 레이블이나 그 아티스트 곡의 장르·표기 가운데 하나라도 국내면 국내
    public Set<Long> findDomesticItunesArtistIds(Collection<Long> itunesArtistIds, Collection<String> domesticLabels) {
        if (itunesArtistIds.isEmpty()) {
            return Set.of();
        }
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("itunesArtistIds", itunesArtistIds)
                .addValue("domesticLabels", orBlank(domesticLabels));
        return new HashSet<>(jdbc.queryForList("""
                SELECT artist.itunes_artist_id FROM artists artist
                WHERE artist.itunes_artist_id IN (:itunesArtistIds)
                  AND (EXISTS (SELECT 1 FROM artist_labels label WHERE label.artist_id = artist.id AND\s"""
                + DOMESTIC_LABEL + """
                )
                       OR EXISTS (SELECT 1 FROM songs song WHERE song.itunes_artist_id = artist.itunes_artist_id
                                  AND\s""" + DOMESTIC_SONG + "))", params, Long.class));
    }

    // 시드 아티스트 곡을 높게 평가했거나 디깅에서 담은 다른 사람(fans)이 높게 평가한 다른 아티스트의 곡.
    // 그렇게 평가한 사람이 많은 곡부터. 탈퇴한 사람은 제외. domesticLabels가 있으면 국내 곡만
    public List<FanRatingRow> findFanRatings(Long userId, Long seedItunesArtistId, int minRatingHalf,
            Collection<String> domesticLabels, LocalDateTime skipSince, int limit) {
        MapSqlParameterSource params = judged(userId, skipSince)
                .addValue("seedItunesArtistId", seedItunesArtistId)
                .addValue("minRatingHalf", minRatingHalf)
                .addValue("domesticLabels", orBlank(domesticLabels))
                .addValue("limit", limit);
        return jdbc.query("""
                WITH fans AS (
                    SELECT review.user_id FROM reviews review JOIN songs liked ON liked.id = review.song_id
                    WHERE liked.itunes_artist_id = :seedItunesArtistId AND review.deleted_at IS NULL
                      AND review.rating_half >= :minRatingHalf AND review.user_id <> :userId
                    UNION
                    SELECT judged.user_id FROM dig_feedback judged JOIN songs liked ON liked.id = judged.song_id
                    WHERE liked.itunes_artist_id = :seedItunesArtistId AND judged.action = 'SAVE'
                      AND judged.user_id <> :userId
                )
                SELECT COUNT(DISTINCT review.user_id) AS fans,
                """ + SONG_COLUMNS + """

                FROM reviews review
                JOIN fans ON fans.user_id = review.user_id
                JOIN users fan ON fan.id = review.user_id AND fan.deleted_at IS NULL
                JOIN songs song ON song.id = review.song_id
                WHERE review.deleted_at IS NULL AND review.rating_half >= :minRatingHalf
                  AND (song.itunes_artist_id IS NULL OR song.itunes_artist_id <> :seedItunesArtistId) AND
                """ + domesticOnly(domesticLabels) + NOT_JUDGED + """
                GROUP BY song.id, song.title, song.artist, song.itunes_artist_id
                ORDER BY fans DESC, MAX(review.created_at) DESC, song.id
                LIMIT :limit
                """, params, (rs, row) -> new FanRatingRow(song(rs), rs.getInt("fans")));
    }

    // 시드 아티스트 곡에 붙은 iTunes 장르. 곡이 많이 붙은 장르부터
    public List<String> findGenres(Long seedItunesArtistId) {
        return jdbc.queryForList("""
                SELECT song.genre FROM songs song
                WHERE song.itunes_artist_id = :seedItunesArtistId AND song.genre IS NOT NULL AND song.genre <> ''
                GROUP BY song.genre
                ORDER BY COUNT(*) DESC, song.genre
                """, new MapSqlParameterSource("seedItunesArtistId", seedItunesArtistId), String.class);
    }

    // 장르(소문자 iTunes 장르명 가운데 하나)가 같은 곡. excludedItunesArtistId가 있으면 그 아티스트는 빼고,
    // 평가가 많고 높은 곡부터. domesticLabels가 있으면 국내 곡만
    public List<ChartRow> findGenreSongs(Long userId, Collection<String> lowerGenres, Long excludedItunesArtistId,
            Collection<String> domesticLabels, LocalDateTime skipSince, int limit) {
        if (lowerGenres.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource params = judged(userId, skipSince)
                .addValue("genres", lowerGenres)
                .addValue("excluded", excludedItunesArtistId, Types.BIGINT)
                .addValue("domesticLabels", orBlank(domesticLabels))
                .addValue("limit", limit);
        return jdbc.query("SELECT song.genre, " + SONG_COLUMNS + """

                FROM songs song
                WHERE LOWER(song.genre) IN (:genres)
                  AND (CAST(:excluded AS BIGINT) IS NULL OR song.itunes_artist_id IS NULL
                       OR song.itunes_artist_id <> :excluded) AND
                """ + domesticOnly(domesticLabels) + NOT_JUDGED + """
                ORDER BY song.review_count DESC, song.average_rating DESC, song.id
                LIMIT :limit
                """, params, (rs, row) -> new ChartRow(song(rs), rs.getString("genre")));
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

    // 팔로우하지 않은 취향 이웃(일치 minPercent 이상, 순위 점수 상위 neighbors명)이 minRatingHalf 이상 준 곡.
    // 한 이웃의 곡이 다른 이웃을 밀어내지 않도록 이웃마다 최근 perNeighbor곡까지. 순위가 앞선 이웃부터, 곡마다 묶는 일은 호출자 몫
    public List<NeighborRatingRow> findNeighborRatings(Long userId, int minPercent, int neighbors, int minRatingHalf,
            LocalDateTime skipSince, int perNeighbor) {
        MapSqlParameterSource params = judged(userId, skipSince)
                .addValue("minPercent", minPercent)
                .addValue("neighbors", neighbors)
                .addValue("minRatingHalf", minRatingHalf)
                .addValue("perNeighbor", perNeighbor);
        return jdbc.query("""
                WITH picked AS (
                    SELECT tn.neighbor_id, tn.match_percent, tn.rank_score
                    FROM taste_neighbors tn
                    JOIN users neighbor ON neighbor.id = tn.neighbor_id AND neighbor.deleted_at IS NULL
                    WHERE tn.user_id = :userId AND tn.match_percent >= :minPercent
                      AND NOT EXISTS (SELECT 1 FROM follows follow
                                      WHERE follow.follower_id = :userId AND follow.followee_id = tn.neighbor_id)
                    ORDER BY tn.rank_score DESC, tn.neighbor_id
                    LIMIT :neighbors
                ),
                rated AS (
                    SELECT review.user_id, review.rating_half, picked.match_percent, picked.rank_score,
                           ROW_NUMBER() OVER (PARTITION BY review.user_id
                                              ORDER BY review.created_at DESC, review.id DESC) AS nth,
                """ + SONG_COLUMNS + """

                    FROM picked
                    JOIN reviews review ON review.user_id = picked.neighbor_id
                    JOIN songs song ON song.id = review.song_id
                    WHERE review.deleted_at IS NULL AND review.rating_half >= :minRatingHalf AND
                """ + NOT_JUDGED + """
                )
                SELECT rated.*, neighbor.username
                FROM rated
                JOIN users neighbor ON neighbor.id = rated.user_id
                WHERE rated.nth <= :perNeighbor
                ORDER BY rated.rank_score DESC, rated.user_id, rated.nth
                """, params, (rs, row) -> new NeighborRatingRow(song(rs), rs.getLong("user_id"),
                rs.getString("username"), rs.getInt("rating_half"), rs.getInt("match_percent")));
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

    // 장르별 인기곡 목록(genre_top_tracks)의 곡. genre는 선호 장르 코드. 장르마다 순위 순
    public List<ChartRow> findGenreTopSongs(Long userId, Collection<String> genreCodes, LocalDateTime skipSince,
            int limit) {
        if (genreCodes.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource params = judged(userId, skipSince)
                .addValue("genres", genreCodes)
                .addValue("limit", limit);
        return jdbc.query("SELECT top.genre AS top_genre, " + SONG_COLUMNS + """

                FROM genre_top_tracks top
                JOIN songs song ON song.id = top.song_id
                WHERE top.genre IN (:genres) AND
                """ + NOT_JUDGED + """
                ORDER BY top.genre, top.position
                LIMIT :limit
                """, params, (rs, row) -> new ChartRow(song(rs), rs.getString("top_genre")));
    }

    // 직접 고르기의 장르 거르기용 곡 장르. 장르가 비어 있는 곡은 빠짐
    public Map<Long, String> findSongGenres(Collection<Long> songIds) {
        if (songIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, String> genres = new HashMap<>();
        jdbc.query("SELECT id, genre FROM songs WHERE id IN (:ids) AND genre IS NOT NULL",
                new MapSqlParameterSource("ids", songIds),
                (ResultSet rs) -> {
                    genres.put(rs.getLong("id"), rs.getString("genre"));
                });
        return genres;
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

    // 주간 디깅 묶음(week_start가 since 이상 until 미만)에 있던 곡. 판단 여부와 관계없음
    public List<SongRef> findWeeklyDigSongs(Long userId, LocalDate since, LocalDate until) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("since", Date.valueOf(since))
                .addValue("until", Date.valueOf(until));
        return jdbc.query("SELECT " + SONG_COLUMNS + """

                FROM songs song
                WHERE song.id IN (
                    SELECT item.song_id FROM weekly_dig_items item
                    JOIN weekly_digs dig ON dig.id = item.weekly_dig_id
                    WHERE dig.user_id = :userId AND dig.week_start >= :since AND dig.week_start < :until)
                """, params, (rs, row) -> song(rs));
    }

    private static MapSqlParameterSource judged(Long userId, LocalDateTime skipSince) {
        return new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("skipSince", Timestamp.valueOf(skipSince));
    }

    // 빈 목록의 IN ()은 문법 오류라 빈 문자열 하나로 갈음
    private static Collection<String> orBlank(Collection<String> values) {
        return values == null || values.isEmpty() ? List.of("") : values;
    }

    private static String domesticOnly(Collection<String> domesticLabels) {
        return domesticLabels == null ? "" : DOMESTIC_SONG + " AND ";
    }

    private static SongRef song(ResultSet rs) throws SQLException {
        return new SongRef(rs.getLong("song_id"), rs.getString("title"), rs.getString("artist"),
                (Long) rs.getObject("itunes_artist_id"));
    }
}
