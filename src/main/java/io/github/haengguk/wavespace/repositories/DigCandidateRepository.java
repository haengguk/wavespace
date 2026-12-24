package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.ArtistSimilar;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Date;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

// 디깅 세션 후보 조회. 개인별 후보 테이블 없이 요청 때마다 최신 평가·팔로우·리스트 상태로 조립하는 집계라 네이티브 SQL
@Repository
public class DigCandidateRepository {

    // 후보 곡 한 곡. 판본 묶기, 아티스트 한 곡 제한, 장르 거르기에 쓰는 값만
    public record SongRef(Long songId, String title, String artist, Long itunesArtistId, String genre) {
    }

    // 내 시드 아티스트. kind는 RATING·PICK·LISTEN_LATER·DIG_SAVE이고 평가가 아니면 ratingHalf는 null
    public record SeedRow(Long artistId, Long itunesArtistId, String name, String kind, Integer ratingHalf) {
    }

    // 디깅에서 담은 아티스트. recentSongs는 최근 기간 안에 담은 곡 수.
    // hasOwnTracks는 본인 대표곡, hasSimilarTracks는 이어진 상위 아티스트의 대표곡 가운데 아직 카드로 낼 곡이 있는지
    public record SavedSeedRow(Long artistId, Long itunesArtistId, String name, int recentSongs, boolean hasOwnTracks,
            boolean hasSimilarTracks) {
    }

    // 시드와 연결된 비슷한 아티스트. rank는 시드마다 가까운 순으로 1부터이고, oneSided는 시드만 상대를 꼽은 연결
    public record LinkRow(Long seedArtistId, Long artistId, Long itunesArtistId, String digStatus, int rank,
            boolean oneSided) {
    }

    // 한 다리 건넌 아티스트와, 그 아티스트를 비슷하다고 꼽은 아티스트(via)
    public record SecondHopRow(Long artistId, Long itunesArtistId, String viaName, Long viaItunesArtistId) {
    }

    // 한 시드에서 시작한 디깅에 나온 아티스트. 우리 표에 없는 아티스트면 artistId와 name은 null.
    // ratingHalf는 디깅에서 판단한 곡에 남긴 가장 높은 별점
    public record ShownArtistRow(Long artistId, Long itunesArtistId, String name, boolean saved, Integer ratingHalf) {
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

    // 아티스트 곡에 붙은 iTunes 장르와 그 곡 수
    public record GenreCount(String genre, int songs) {
    }

    public record YearRange(int from, int to) {

        public boolean contains(int year) {
            return from <= year && year <= to;
        }
    }

    // 같은 장르의 곡 찾기 조건. lowerGenres는 소문자 iTunes 장르명이고 나머지는 null이면 거르지 않음.
    // excludedItunesArtistId는 뺄 아티스트, domesticLabels는 국내 곡만 볼 때의 국내 레이블, years는 발매 연도
    public record GenreSongFilter(Collection<String> lowerGenres, Long excludedItunesArtistId,
            Collection<String> domesticLabels, YearRange years) {
    }

    // 시드와 같은 레이블·유통사 아티스트. kind는 LABEL·DISTRIBUTOR이고 labelName은 시드 쪽 표기
    public record LabelMateRow(Long artistId, Long itunesArtistId, String digStatus, String labelName, String kind) {
    }

    // 국내 시드와 같은 레이블·유통사를 쓰는 모르는 국내 아티스트. labelName은 시드 쪽 표기
    public record DomesticMateRow(Long seedArtistId, Long artistId, String labelName, String kind) {
    }

    // fans는 시드를 높게 평가하고 이 곡도 높게 평가한 사람 수
    public record FanRatingRow(SongRef song, int fans) {
    }

    // 지금 낼 수 있는 곡. 내린 곡과 철이 아닌 시즌 곡은 제외.
    // 시즌 장르는 Holiday와 이름에 Christmas가 든 장르이고 한국 스토어 표기도 함께 봄
    private static final String AVAILABLE_SONG = """
            song.catalog_status = 'ACTIVE'
            AND (:seasonal OR song.genre IS NULL OR LOWER(song.genre) NOT IN ('holiday', '홀리데이')
                 AND LOWER(song.genre) NOT LIKE '%christmas%' AND song.genre NOT LIKE '%크리스마스%')
            """;
    // 모든 소스의 후보가 되는 곡. 낼 수 있는 곡에서 내가 리뷰·들은 기록·나중에 듣기를 남긴 곡, 담았거나 평가한 곡,
    // skipSince 이후 넘긴 곡을 뺌. 같은 곡의 다른 판까지 보는 것은 리뷰뿐.
    // 곡과 묶음을 한 조건으로 합치면 곡마다 내 리뷰를 모두 읽게 되어, 각자 인덱스를 쓰도록 둘로 나눔
    private static final String CANDIDATE_SONG = AVAILABLE_SONG + """
            AND NOT EXISTS (SELECT 1 FROM reviews mine WHERE mine.user_id = :userId AND mine.song_id = song.id
                            AND mine.deleted_at IS NULL)
            AND NOT EXISTS (SELECT 1 FROM songs rated JOIN reviews mine ON mine.song_id = rated.id
                            WHERE rated.version_group_id = song.version_group_id AND mine.user_id = :userId
                              AND mine.deleted_at IS NULL)
            AND NOT EXISTS (SELECT 1 FROM listens heard WHERE heard.user_id = :userId AND heard.song_id = song.id)
            AND NOT EXISTS (SELECT 1 FROM listen_later saved WHERE saved.user_id = :userId AND saved.song_id = song.id)
            AND NOT EXISTS (SELECT 1 FROM dig_feedback judged WHERE judged.user_id = :userId
                            AND judged.song_id = song.id
                            AND (judged.action <> 'SKIP' OR judged.updated_at >= :skipSince))
            """;
    // 내가 판단한 곡 수의 상한. 판단한 곡을 빼기 전에 이만큼 더 읽어 두면, 빼고 난 뒤에도 원하는 수가 남음.
    // 리뷰 하나로 같은 곡의 모든 판이 빠지므로 그 판들도 셈
    private static final String JUDGED_COUNT = """
            (SELECT COUNT(*) FROM reviews WHERE user_id = :userId)
            + (SELECT COUNT(*) FROM reviews mine JOIN songs rated ON rated.id = mine.song_id
               JOIN songs version ON version.version_group_id = rated.version_group_id
               WHERE mine.user_id = :userId AND mine.deleted_at IS NULL)
            + (SELECT COUNT(*) FROM listens WHERE user_id = :userId)
            + (SELECT COUNT(*) FROM listen_later WHERE user_id = :userId)
            + (SELECT COUNT(*) FROM dig_feedback WHERE user_id = :userId)
            """;
    // 시즌 곡을 내는 첫 달. 12월까지
    private static final int SEASON_START_MONTH = 11;
    // 새 곡 절반을 고를 때 한 곡마다 훑을 곡 수. 한 아티스트의 대표곡이 최대 10곡
    private static final int FRESH_SAMPLE_PER_SONG = 10;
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
    private static final String SONG_COLUMNS =
            "song.id AS song_id, song.title, song.artist, song.itunes_artist_id, song.genre";
    // 곡 ID를 이미 아는 조회용. 곡이 많아지면 플래너가 songs 전체를 읽어, 한 곡씩 기본 키로 찾도록 OFFSET 0으로 펼치기를 막음
    private static final String SONG_BY_ID = """
            CROSS JOIN LATERAL (SELECT id, title, artist, itunes_artist_id, genre, catalog_status, version_group_id
                                FROM songs WHERE id = %s OFFSET 0) song
            """;
    // findKnownItunesArtistIds의 결과를 배열로 받아 비교. 세션 한 번에 여러 조회가 같은 집계를 되풀이하지 않게 함
    private static final String KNOWN_IDS = "(SELECT UNNEST(CAST(:known AS BIGINT[])))";
    // 국내 레이블: 한글 표기이거나 국내 아티스트로 보는 레이블·유통사(정규화 이름)
    private static final String DOMESTIC_LABEL =
            "(label.name ~ '[가-힣]' OR label.normalized IN (:domesticLabels))";
    // 한국 장르의 iTunes 이름. 하위 장르 목록에서 가져와 Trot·Korean처럼 'Korean …' 꼴이 아닌 장르도 같은 기준
    private static final String KOREAN_GENRES = AppleSubgenre.koreanItunesNames().stream().sorted()
            .map(name -> "'" + name + "'")
            .collect(Collectors.joining(", "));
    // 국내 곡: 한국 장르(목록에 없는 Korean …·한국 … 포함), 한글 제목·아티스트 표기, 국내 레이블을 쓰는 아티스트의 곡
    private static final String DOMESTIC_SONG_TEXT = "(LOWER(song.genre) IN ('케이팝', " + KOREAN_GENRES + """
            ) OR LOWER(song.genre) LIKE 'korean %' OR song.genre LIKE '한국 %'
             OR song.title ~ '[가-힣]' OR song.artist ~ '[가-힣]')
            """;
    private static final String DOMESTIC_SONG = "(" + DOMESTIC_SONG_TEXT + """
             OR EXISTS (SELECT 1 FROM artists owner JOIN artist_labels label ON label.artist_id = owner.id
                        WHERE owner.itunes_artist_id = song.itunes_artist_id AND\s""" + DOMESTIC_LABEL + "))";
    // 국내 아티스트. OFFSET 0은 아티스트 몇 명을 보려고 레이블 표 전체를 미리 읽어 두는 계획 방지
    private static final String DOMESTIC_ARTIST =
            "(EXISTS (SELECT 1 FROM artist_labels label WHERE label.artist_id = artist.id AND " + DOMESTIC_LABEL + """
             OFFSET 0)
             OR EXISTS (SELECT 1 FROM songs song WHERE song.itunes_artist_id = artist.itunes_artist_id
                        AND\s""" + DOMESTIC_SONG_TEXT + " OFFSET 0))";
    // 아직 낼 대표곡이 남은 아티스트
    private static final String HAS_DIG_TRACK = """
            EXISTS (SELECT 1 FROM artist_dig_tracks track JOIN songs song ON song.id = track.song_id
                    WHERE track.artist_id = artist.id AND
            """ + CANDIDATE_SONG + " OFFSET 0)";
    // 같은 레이블의 근거로 쓰는 이름. 레이블 칸에 적혀도 큰 유통사(largeDistributors)는 장르가 섞여
    // 허용한 유통사(distributors)가 아니면 쓰지 않음
    private static final String SHARED_LABEL = """
            ((label.kind = 'LABEL' AND label.normalized NOT IN (:largeDistributors))
             OR label.normalized IN (:distributors))
            """;
    // 모르는 아티스트의 아직 판단하지 않은 곡. 아티스트 ID가 없는 예전 곡은 모르는 아티스트인지 알 수 없어 제외
    private static final String UNKNOWN_SONG = "song.itunes_artist_id IS NOT NULL AND song.itunes_artist_id NOT IN "
            + KNOWN_IDS + " AND " + CANDIDATE_SONG;

    private final NamedParameterJdbcTemplate jdbc;
    private final Clock clock;

    public DigCandidateRepository(NamedParameterJdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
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
    public List<SavedSeedRow> findSavedSeeds(Long userId, Collection<Long> knownItunesArtistIds,
            LocalDateTime repeatSince, LocalDateTime skipSince, int perSeed) {
        MapSqlParameterSource params = judged(userId, skipSince, knownItunesArtistIds)
                .addValue("repeatSince", Timestamp.valueOf(repeatSince))
                .addValue("perSeed", perSeed);
        // 저장한 연결을 모두 쓰면 순서가 결과를 바꾸지 않음. 수백 명을 담은 사람마다 순서를 계산하면 느려 생략
        boolean allLinks = perSeed >= ArtistSimilar.MAX_POSITION;
        String orderJoins = allLinks ? "" : SimilarLinkOrder.JOINS;
        String nearest = allLinks ? "" : " ORDER BY " + SimilarLinkOrder.ORDER_BY + " LIMIT :perSeed";
        return jdbc.query("""
                SELECT artist.id AS artist_id, artist.itunes_artist_id, artist.name, saved.recent_songs,
                       EXISTS (
                           SELECT 1
                           FROM artist_dig_tracks track
                           JOIN songs song ON song.id = track.song_id
                           WHERE track.artist_id = artist.id AND
                """ + CANDIDATE_SONG + """
                       ) AS has_own_tracks,
                       EXISTS (
                           SELECT 1
                           FROM (
                               SELECT link.similar_artist_id
                               FROM artist_similars link
                               """ + orderJoins + """
                               WHERE link.artist_id = artist.id AND link.similar_artist_id IS NOT NULL
                                 AND link.similar_artist_id <> link.artist_id
                               """ + nearest + """
                           ) top
                           JOIN artists similar_artist ON similar_artist.id = top.similar_artist_id
                           JOIN artist_dig_tracks track ON track.artist_id = similar_artist.id
                           JOIN songs song ON song.id = track.song_id
                           WHERE similar_artist.itunes_artist_id NOT IN\s""" + KNOWN_IDS + " AND " + CANDIDATE_SONG + """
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

    // 시드마다 가까운 순 perSeed명까지. 시드 자신으로 이어진 연결은 제외
    public List<LinkRow> findLinks(Collection<Long> seedArtistIds, int perSeed) {
        if (seedArtistIds.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("seedIds", seedArtistIds)
                .addValue("perSeed", perSeed);
        return jdbc.query("""
                SELECT ranked.*
                FROM (
                    SELECT link.artist_id AS seed_artist_id, link.similar_artist_id AS artist_id,
                           link_target.itunes_artist_id, link_target.dig_status,
                           """ + SimilarLinkOrder.ONE_SIDED + """
                            AS one_sided,
                           ROW_NUMBER() OVER (PARTITION BY link.artist_id ORDER BY\s""" + SimilarLinkOrder.ORDER_BY + """
                           ) AS rank
                    FROM artist_similars link
                    """ + SimilarLinkOrder.JOINS + """
                    WHERE link.artist_id IN (:seedIds) AND link.similar_artist_id IS NOT NULL
                      AND link.similar_artist_id <> link.artist_id
                ) ranked
                WHERE ranked.rank <= :perSeed
                ORDER BY ranked.seed_artist_id, ranked.rank
                """, params, (rs, row) -> new LinkRow(rs.getLong("seed_artist_id"), rs.getLong("artist_id"),
                rs.getLong("itunes_artist_id"), rs.getString("dig_status"), rs.getInt("rank"),
                rs.getBoolean("one_sided")));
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
                rs.getLong("itunes_artist_id"), rs.getString("dig_status"), row + 1, false));
    }

    // 비슷한 아티스트(nearArtistIds)가 비슷하다고 꼽은 아티스트. 여럿이 가깝게 꼽을수록 앞.
    // 많은 아티스트에게 꼽히는 인기 아티스트는 어느 시드에서나 앞에 오지 않도록 꼽힌 수의 제곱근으로 나눔.
    // via는 가장 가깝게 꼽은 아티스트
    public List<SecondHopRow> findSecondHopArtists(Long seedArtistId, Collection<Long> nearArtistIds, int limit) {
        if (nearArtistIds.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("seedId", seedArtistId)
                .addValue("nearIds", nearArtistIds)
                .addValue("maxLinks", ArtistSimilar.MAX_POSITION)
                .addValue("limit", limit);
        return jdbc.query("""
                SELECT hop.artist_id, hop.itunes_artist_id, via.name AS via_name,
                       via.itunes_artist_id AS via_itunes_artist_id
                FROM (
                    SELECT link.similar_artist_id AS artist_id, target.itunes_artist_id,
                           (ARRAY_AGG(link.artist_id ORDER BY link.position, link.artist_id))[1] AS via_id,
                           SUM(:maxLinks + 1 - link.position) / SQRT((
                               SELECT COUNT(*) FROM artist_similars incoming
                               WHERE incoming.similar_artist_id = link.similar_artist_id)) AS weight
                    FROM artist_similars link
                    JOIN artists target ON target.id = link.similar_artist_id AND target.dig_status = 'FOUND'
                    WHERE link.artist_id IN (:nearIds) AND link.similar_artist_id NOT IN (:nearIds)
                      AND link.similar_artist_id <> :seedId
                    GROUP BY link.similar_artist_id, target.itunes_artist_id
                ) hop
                JOIN artists via ON via.id = hop.via_id
                ORDER BY hop.weight DESC, hop.artist_id
                LIMIT :limit
                """, params, (rs, row) -> new SecondHopRow(rs.getLong("artist_id"), rs.getLong("itunes_artist_id"),
                rs.getString("via_name"), rs.getLong("via_itunes_artist_id")));
    }

    // 이 시드에서 시작한 디깅에 since 이후 나온 아티스트. 마지막으로 판단한 지 오래된 순이고, 그 시각은 담은 아티스트의
    // 다른 곡처럼 시드가 다르게 적힌 판단까지 봄. 시드 자신은 제외
    public List<ShownArtistRow> findShownArtists(Long userId, Long seedArtistId, LocalDateTime since) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("seedId", seedArtistId)
                .addValue("since", Timestamp.valueOf(since));
        return jdbc.query("""
                SELECT artist.id AS artist_id, shown.itunes_artist_id, artist.name, shown.saved, shown.rating_half
                FROM (
                    SELECT song.itunes_artist_id, BOOL_OR(judged.action = 'SAVE') AS saved,
                           MAX(review.rating_half) AS rating_half, MAX(judged.updated_at) AS judged_at
                    FROM dig_feedback judged
                    JOIN songs song ON song.id = judged.song_id
                    LEFT JOIN reviews review ON review.song_id = song.id AND review.user_id = judged.user_id
                         AND review.deleted_at IS NULL
                    WHERE judged.user_id = :userId AND judged.updated_at >= :since
                      AND song.itunes_artist_id IS NOT NULL
                    GROUP BY song.itunes_artist_id
                    HAVING BOOL_OR(judged.seed_artist_id = :seedId AND judged.seed_kind = 'SEED')
                ) shown
                LEFT JOIN artists artist ON artist.itunes_artist_id = shown.itunes_artist_id
                WHERE artist.id IS DISTINCT FROM :seedId
                ORDER BY shown.judged_at, shown.itunes_artist_id
                """, params, (rs, row) -> new ShownArtistRow((Long) rs.getObject("artist_id"),
                rs.getLong("itunes_artist_id"), rs.getString("name"), rs.getBoolean("saved"),
                (Integer) rs.getObject("rating_half")));
    }

    // 시드와 같은 레이블(자체 발매는 수집 때 제외)이나 허용한 유통사를 쓰는 아티스트. 아티스트마다 가장 가까운 이름 하나.
    // 레이블이 유통사보다 먼저이고, 쓰는 아티스트가 적은(작은) 레이블부터. 같은 순위 안에서는 salt로 날마다 다르게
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
                    WHERE label.artist_id = :seedId AND
                """ + SHARED_LABEL + """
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

    // 여러 국내 시드와 같은 레이블·유통사를 쓰는 모르는 국내 아티스트. 낼 곡이 남은 아티스트만 이름마다 perLabel명까지 salt로 날마다 다르게.
    // 시드마다 레이블이 유통사보다 먼저이고, 쓰는 아티스트가 적은(작은) 이름부터.
    // 큰 이름은 수백 명이 쓰므로 먼저 섞어 놓고 perLabel명이 찰 때까지만 국내인지와 남은 곡을 확인
    public List<DomesticMateRow> findDomesticLabelMates(Long userId, Collection<Long> seedArtistIds,
            Collection<Long> knownItunesArtistIds, Collection<String> distributors, Collection<String> domesticLabels,
            LocalDateTime skipSince, String salt, int perLabel) {
        if (seedArtistIds.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource params = judged(userId, skipSince, knownItunesArtistIds)
                .addValue("seedIds", seedArtistIds)
                .addValue("distributors", orBlank(distributors))
                .addValue("largeDistributors", orBlank(domesticLabels))
                .addValue("domesticLabels", orBlank(domesticLabels))
                .addValue("salt", salt)
                .addValue("perLabel", perLabel);
        return jdbc.query("""
                WITH seed_labels AS MATERIALIZED (
                    SELECT label.artist_id AS seed_artist_id, label.kind, label.normalized, label.name
                    FROM artist_labels label
                    WHERE label.artist_id IN (:seedIds) AND
                """ + SHARED_LABEL + """
                ), mates AS MATERIALIZED (
                    SELECT names.kind, names.normalized, names.artists, mate.id AS artist_id,
                           ROW_NUMBER() OVER () AS nth
                    FROM (
                        SELECT seed.kind, seed.normalized,
                               (SELECT COUNT(*) FROM artist_labels shared
                                WHERE shared.kind = seed.kind AND shared.normalized = seed.normalized) AS artists
                        FROM (SELECT DISTINCT kind, normalized FROM seed_labels) seed
                    ) names
                    CROSS JOIN LATERAL (
                        SELECT artist.id
                        FROM (
                            SELECT owner.id, owner.itunes_artist_id
                            FROM artist_labels shared
                            JOIN artists owner ON owner.id = shared.artist_id
                            WHERE shared.kind = names.kind AND shared.normalized = names.normalized
                            ORDER BY MD5(owner.id || :salt)
                        ) artist
                        WHERE artist.itunes_artist_id NOT IN\s""" + KNOWN_IDS + " AND " + DOMESTIC_ARTIST + " AND "
                + HAS_DIG_TRACK + """

                        LIMIT :perLabel
                    ) mate
                )
                SELECT seed.seed_artist_id, mates.artist_id, seed.name AS label_name, seed.kind
                FROM seed_labels seed
                JOIN mates ON mates.kind = seed.kind AND mates.normalized = seed.normalized
                ORDER BY seed.seed_artist_id, CASE WHEN seed.kind = 'LABEL' THEN 0 ELSE 1 END, mates.artists, mates.nth
                """, params, (rs, row) -> new DomesticMateRow(rs.getLong("seed_artist_id"), rs.getLong("artist_id"),
                rs.getString("label_name"), rs.getString("kind")));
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
                WHERE artist.itunes_artist_id IN (:itunesArtistIds) AND\s""" + DOMESTIC_ARTIST, params, Long.class));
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
                JOIN users fan ON fan.id = review.user_id AND fan.deleted_at IS NULL AND fan.role = 'USER'
                JOIN songs song ON song.id = review.song_id
                WHERE review.deleted_at IS NULL AND review.rating_half >= :minRatingHalf
                  AND (song.itunes_artist_id IS NULL OR song.itunes_artist_id <> :seedItunesArtistId) AND
                """ + domesticOnly(domesticLabels) + CANDIDATE_SONG + """
                GROUP BY song.id, song.title, song.artist, song.itunes_artist_id, song.genre
                ORDER BY fans DESC, MAX(review.created_at) DESC, song.id
                LIMIT :limit
                """, params, (rs, row) -> new FanRatingRow(song(rs), rs.getInt("fans")));
    }

    // 시드 아티스트 곡에 붙은 iTunes 장르. 곡이 많이 붙은 장르부터
    public List<GenreCount> findGenres(Long seedItunesArtistId) {
        return findGenresByArtist(List.of(seedItunesArtistId)).getOrDefault(seedItunesArtistId, List.of());
    }

    // 여러 아티스트의 장르를 한 번에. 장르가 없는 아티스트는 빠짐
    public Map<Long, List<GenreCount>> findGenresByArtist(Collection<Long> itunesArtistIds) {
        if (itunesArtistIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, List<GenreCount>> genres = new LinkedHashMap<>();
        jdbc.query("""
                SELECT song.itunes_artist_id, song.genre, COUNT(*) AS songs FROM songs song
                WHERE song.itunes_artist_id IN (:itunesArtistIds) AND song.genre IS NOT NULL AND song.genre <> ''
                GROUP BY song.itunes_artist_id, song.genre
                ORDER BY song.itunes_artist_id, songs DESC, song.genre
                """, new MapSqlParameterSource("itunesArtistIds", itunesArtistIds), (ResultSet rs) -> {
            genres.computeIfAbsent(rs.getLong("itunes_artist_id"), key -> new ArrayList<>())
                    .add(new GenreCount(rs.getString("genre"), rs.getInt("songs")));
        });
        return genres;
    }

    // 아티스트(iTunes ID)마다 곡 발매 연도의 가운데 값. 곡이 없는 아티스트는 빠짐
    public Map<Long, Integer> findMedianReleaseYears(Collection<Long> itunesArtistIds) {
        if (itunesArtistIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, Integer> years = new HashMap<>();
        jdbc.query("""
                SELECT itunes_artist_id, PERCENTILE_DISC(0.5) WITHIN GROUP (ORDER BY release_year) AS median_year
                FROM songs WHERE itunes_artist_id IN (:itunesArtistIds)
                GROUP BY itunes_artist_id
                """, new MapSqlParameterSource("itunesArtistIds", itunesArtistIds), (ResultSet rs) -> {
            years.put(rs.getLong("itunes_artist_id"), rs.getInt("median_year"));
        });
        return years;
    }

    // 조건에 맞는 곡 limit곡. 절반은 평가가 많고 높은 곡부터, 절반은 대표곡 가운데 salt로 날마다 다르게 고른
    // 아티스트의 한 곡씩. 평가 순으로만 고르면 새로 모은 곡은 평가가 없고 ID가 커서 나올 수 없음. 한쪽이 모자라면 다른 쪽이 채움
    public List<ChartRow> findGenreSongs(Long userId, GenreSongFilter filter, LocalDateTime skipSince, String salt,
            int limit) {
        if (filter.lowerGenres().isEmpty()) {
            return List.of();
        }
        Collection<String> domesticLabels = filter.domesticLabels();
        YearRange years = filter.years();
        MapSqlParameterSource params = judged(userId, skipSince)
                .addValue("genres", filter.lowerGenres())
                .addValue("excluded", filter.excludedItunesArtistId(), Types.BIGINT)
                .addValue("fromYear", years == null ? null : years.from(), Types.INTEGER)
                .addValue("toYear", years == null ? null : years.to(), Types.INTEGER)
                .addValue("domesticLabels", orBlank(domesticLabels))
                .addValue("salt", salt)
                .addValue("limit", limit)
                .addValue("sampleSongs", limit * FRESH_SAMPLE_PER_SONG);
        // 해외 곡이 많은 장르에서 곡마다 레이블을 찾으면 느려, 그 장르 아티스트의 레이블을 먼저 한 번씩만 확인
        String labeled = domesticLabels == null ? "" : """
                labeled AS MATERIALIZED (
                    SELECT artist.itunes_artist_id
                    FROM (SELECT DISTINCT itunes_artist_id FROM songs WHERE LOWER(genre) IN (:genres)) same_genre
                    JOIN artists artist ON artist.itunes_artist_id = same_genre.itunes_artist_id
                    WHERE EXISTS (SELECT 1 FROM artist_labels label
                                  WHERE label.artist_id = artist.id AND\s""" + DOMESTIC_LABEL + """
                                  OFFSET 0)
                ),
                """;
        String matched = """
                LOWER(song.genre) IN (:genres)
                AND (CAST(:excluded AS BIGINT) IS NULL OR song.itunes_artist_id IS NULL
                     OR song.itunes_artist_id <> :excluded)
                """ + (years == null ? "" : " AND song.release_year BETWEEN :fromYear AND :toYear")
                + (domesticLabels == null ? "" : " AND (" + DOMESTIC_SONG_TEXT
                + " OR song.itunes_artist_id IN (SELECT itunes_artist_id FROM labeled))");
        List<ChartRow> popular = new ArrayList<>();
        List<ChartRow> fresh = new ArrayList<>();
        jdbc.query("WITH " + labeled + "popular AS (SELECT " + SONG_COLUMNS + """
                    , ROW_NUMBER() OVER (ORDER BY song.review_count DESC, song.average_rating DESC, song.id) AS nth
                    FROM (
                        SELECT song.* FROM songs song WHERE\s""" + matched + " AND " + AVAILABLE_SONG + """
                        ORDER BY song.review_count DESC, song.average_rating DESC, song.id
                        LIMIT :limit +\s""" + JUDGED_COUNT + """
                    ) song
                    WHERE\s""" + CANDIDATE_SONG + """
                    ORDER BY nth
                    LIMIT :limit
                ), fresh AS (
                    SELECT one.*, ROW_NUMBER() OVER (ORDER BY HASHTEXT(one.artist_id || :salt), one.artist_id) AS nth
                    FROM (
                        SELECT DISTINCT ON (track.artist_id) track.artist_id,\s""" + SONG_COLUMNS + """

                        FROM (
                            SELECT song.* FROM songs song WHERE\s""" + matched + """
                              AND song.itunes_artist_id IS NOT NULL
                            ORDER BY HASHTEXT(song.itunes_artist_id || :salt), song.itunes_artist_id
                            LIMIT :sampleSongs
                        ) song
                        JOIN artist_dig_tracks track ON track.song_id = song.id
                        WHERE\s""" + CANDIDATE_SONG + """
                        ORDER BY track.artist_id, HASHTEXT(song.id || :salt)
                    ) one
                    ORDER BY nth
                    LIMIT :limit
                )
                SELECT FALSE AS is_fresh, nth, song_id, title, artist, itunes_artist_id, genre FROM popular
                UNION ALL
                SELECT TRUE, nth, song_id, title, artist, itunes_artist_id, genre FROM fresh
                ORDER BY is_fresh, nth
                """, params, (ResultSet rs) -> {
            (rs.getBoolean("is_fresh") ? fresh : popular).add(new ChartRow(song(rs), rs.getString("genre")));
        });

        Map<Long, ChartRow> picked = new LinkedHashMap<>();
        fillUpTo(picked, limit / 2, popular);
        fillUpTo(picked, limit, fresh);
        fillUpTo(picked, limit, popular);
        return List.copyOf(picked.values());
    }

    // 이미 고른 곡은 건너뛰고 size곡이 될 때까지 앞에서부터
    private static void fillUpTo(Map<Long, ChartRow> picked, int size, List<ChartRow> rows) {
        for (ChartRow row : rows) {
            if (picked.size() >= size) {
                return;
            }
            picked.putIfAbsent(row.song().songId(), row);
        }
    }

    // 주어진 장르(소문자) 가운데 모르는 국내 아티스트의 곡이 하나라도 남은 장르. 아래 조회와 같은 조건
    public Set<String> findUsableDomesticGenres(Long userId, Collection<String> lowerGenres,
            Collection<Long> knownItunesArtistIds, Collection<String> domesticLabels, LocalDateTime skipSince) {
        if (lowerGenres.isEmpty()) {
            return Set.of();
        }
        MapSqlParameterSource params = judged(userId, skipSince, knownItunesArtistIds)
                .addValue("genres", lowerGenres)
                .addValue("domesticLabels", orBlank(domesticLabels));
        return new HashSet<>(jdbc.queryForList("""
                SELECT genres.name
                FROM UNNEST(CAST(ARRAY[:genres] AS TEXT[])) AS genres(name)
                CROSS JOIN LATERAL (
                    SELECT 1 FROM songs song WHERE LOWER(song.genre) = genres.name AND
                """ + DOMESTIC_SONG + " AND " + UNKNOWN_SONG + """
                    LIMIT 1
                ) usable
                """, params, String.class));
    }

    // 주어진 장르(소문자)마다 모르는 국내 아티스트의 곡을 아티스트당 한 곡(평가가 많고 높은 곡부터).
    // 장르에 곡이 많으면 전부 확인하기 느려, salt로 날마다 다르게 고른 아티스트들의 sampleSongs곡만 보고 거름(MD5보다 빠른 HASHTEXT).
    // 장르마다 따로 골라, 곡이 많은 장르가 다른 시드의 장르를 밀어내지 않음
    public List<ChartRow> findUnknownDomesticGenreSongs(Long userId, Collection<String> lowerGenres,
            Collection<Long> knownItunesArtistIds, Collection<String> domesticLabels, LocalDateTime skipSince,
            String salt, int sampleSongs) {
        if (lowerGenres.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource params = judged(userId, skipSince, knownItunesArtistIds)
                .addValue("genres", lowerGenres)
                .addValue("domesticLabels", orBlank(domesticLabels))
                .addValue("salt", salt)
                .addValue("sampleSongs", sampleSongs);
        return jdbc.query("""
                SELECT song.*
                FROM UNNEST(CAST(ARRAY[:genres] AS TEXT[])) AS genres(name)
                CROSS JOIN LATERAL (
                    SELECT DISTINCT ON (song.itunes_artist_id)\s""" + SONG_COLUMNS + """

                    FROM (
                        SELECT * FROM songs
                        WHERE LOWER(genre) = genres.name AND itunes_artist_id IS NOT NULL
                        ORDER BY HASHTEXT(itunes_artist_id || :salt), itunes_artist_id
                        LIMIT :sampleSongs
                    ) song
                    WHERE\s""" + UNKNOWN_SONG + """
                    ORDER BY song.itunes_artist_id, song.review_count DESC, song.average_rating DESC, song.id
                ) song
                WHERE\s""" + DOMESTIC_SONG + """
                ORDER BY song.song_id
                """, params, (rs, row) -> new ChartRow(song(rs), rs.getString("genre")));
    }

    // 아티스트(iTunes ID)마다 가진 Apple 하위 장르 ID
    public Map<Long, List<Integer>> findSubgenres(Collection<Long> itunesArtistIds) {
        if (itunesArtistIds.isEmpty()) {
            return Map.of();
        }
        Map<Long, List<Integer>> subgenres = new LinkedHashMap<>();
        jdbc.query("""
                SELECT owned.itunes_artist_id, owned.subgenre_id FROM artist_subgenres owned
                WHERE owned.itunes_artist_id IN (:itunesArtistIds)
                ORDER BY owned.itunes_artist_id, owned.subgenre_id
                """, new MapSqlParameterSource("itunesArtistIds", itunesArtistIds), (ResultSet rs) -> {
            subgenres.computeIfAbsent(rs.getLong("itunes_artist_id"), key -> new ArrayList<>())
                    .add(rs.getInt("subgenre_id"));
        });
        return subgenres;
    }

    // 하위 장르마다 모르는 아티스트(artists.id)를 salt로 날마다 다르게 perSubgenre명까지. 낼 곡이 남은 아티스트만.
    // 큰 장르는 수천 명이라 먼저 섞어 놓고 perSubgenre명이 찰 때까지만 확인
    public Map<Integer, List<Long>> findSubgenreArtists(Long userId, Collection<Integer> subgenreIds,
            Collection<Long> knownItunesArtistIds, LocalDateTime skipSince, String salt, int perSubgenre) {
        if (subgenreIds.isEmpty()) {
            return Map.of();
        }
        MapSqlParameterSource params = judged(userId, skipSince, knownItunesArtistIds)
                .addValue("subgenreIds", subgenreIds)
                .addValue("salt", salt)
                .addValue("perSubgenre", perSubgenre);
        Map<Integer, List<Long>> artists = new LinkedHashMap<>();
        jdbc.query("""
                SELECT subgenres.id AS subgenre_id, mate.id AS artist_id
                FROM UNNEST(CAST(ARRAY[:subgenreIds] AS INTEGER[])) AS subgenres(id)
                CROSS JOIN LATERAL (
                    SELECT artist.id
                    FROM (
                        SELECT shared.itunes_artist_id FROM artist_subgenres shared
                        WHERE shared.subgenre_id = subgenres.id
                        ORDER BY HASHTEXT(shared.itunes_artist_id || :salt), shared.itunes_artist_id
                    ) shared
                    CROSS JOIN LATERAL (
                        SELECT id FROM artists WHERE itunes_artist_id = shared.itunes_artist_id OFFSET 0
                    ) artist
                    WHERE shared.itunes_artist_id NOT IN\s""" + KNOWN_IDS + " AND " + HAS_DIG_TRACK + """

                    LIMIT :perSubgenre
                ) mate
                """, params, (ResultSet rs) -> {
            artists.computeIfAbsent(rs.getInt("subgenre_id"), key -> new ArrayList<>()).add(rs.getLong("artist_id"));
        });
        return artists;
    }

    public List<DigTrackRow> findDigTracks(Collection<Long> artistIds, Long userId, LocalDateTime skipSince) {
        if (artistIds.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource params = judged(userId, skipSince).addValue("artistIds", artistIds);
        return jdbc.query("""
                WITH tracks AS MATERIALIZED (
                    SELECT track.artist_id, track.position, song.*
                    FROM artist_dig_tracks track
                """ + SONG_BY_ID.formatted("track.song_id") + """
                    WHERE track.artist_id IN (:artistIds)
                )
                SELECT song.artist_id, song.position,\s""" + SONG_COLUMNS + """

                FROM tracks song
                WHERE
                """ + CANDIDATE_SONG + """
                ORDER BY song.artist_id, song.position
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
                JOIN users friend ON friend.id = review.user_id AND friend.deleted_at IS NULL AND friend.role = 'USER'
                JOIN songs song ON song.id = review.song_id
                WHERE review.deleted_at IS NULL AND review.rating_half >= :minRatingHalf
                  AND review.created_at >= :since AND
                """ + CANDIDATE_SONG + """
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
                         AND neighbor.role = 'USER'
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
                """ + CANDIDATE_SONG + """
                )
                SELECT rated.*, neighbor.username
                FROM rated
                JOIN users neighbor ON neighbor.id = rated.user_id
                WHERE rated.nth <= :perNeighbor
                ORDER BY rated.rank_score DESC, rated.user_id, rated.nth
                """, params, (rs, row) -> new NeighborRatingRow(song(rs), rs.getLong("user_id"),
                rs.getString("username"), rs.getInt("rating_half"), rs.getInt("match_percent")));
    }

    // 내가 높게 평가했거나 좋아요한 곡이 담긴 남의 공개 리스트의 다른 곡. 운영자 리스트는 제외, 곡마다 좋아요가 많은 리스트 하나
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
                JOIN users owner ON owner.id = list.user_id AND owner.role = 'USER'
                JOIN list_items item ON item.list_id = list.id AND item.song_id IS NOT NULL
                     AND item.song_id <> anchor_item.song_id
                JOIN songs song ON song.id = item.song_id
                WHERE
                """ + CANDIDATE_SONG + """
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
        return jdbc.query("SELECT DISTINCT ON (song.id) " + SONG_COLUMNS + """

                FROM chart_entries entry
                JOIN songs song ON song.id = entry.song_id
                WHERE entry.chart_type = 'SONGS'
                  AND (:anyGenre OR LOWER(song.genre) IN (:genres)) AND
                """ + CANDIDATE_SONG + """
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
                """ + CANDIDATE_SONG + """
                ORDER BY top.genre, top.position
                LIMIT :limit
                """, params, (rs, row) -> new ChartRow(song(rs), rs.getString("top_genre")));
    }

    public List<String> findPreferredGenres(Long userId) {
        return jdbc.queryForList("SELECT genre FROM user_preferred_genres WHERE user_id = :userId ORDER BY genre",
                new MapSqlParameterSource("userId", userId), String.class);
    }

    // 판본만 다른 같은 곡까지 거르기 위한 이미 판단한 곡 목록. CANDIDATE_SONG의 곡 단위 제외와 같은 기준
    public List<SongRef> findJudgedSongs(Long userId, LocalDateTime skipSince) {
        return jdbc.query("SELECT " + SONG_COLUMNS + """

                FROM (
                    SELECT mine.song_id FROM reviews mine
                    WHERE mine.user_id = :userId AND mine.deleted_at IS NULL AND mine.song_id IS NOT NULL
                    UNION
                    SELECT version.id FROM reviews mine JOIN songs rated ON rated.id = mine.song_id
                    JOIN songs version ON version.version_group_id = rated.version_group_id
                    WHERE mine.user_id = :userId AND mine.deleted_at IS NULL
                    UNION
                    SELECT heard.song_id FROM listens heard WHERE heard.user_id = :userId AND heard.song_id IS NOT NULL
                    UNION
                    SELECT saved.song_id FROM listen_later saved
                    WHERE saved.user_id = :userId AND saved.song_id IS NOT NULL
                    UNION
                    SELECT judged.song_id FROM dig_feedback judged
                    WHERE judged.user_id = :userId AND (judged.action <> 'SKIP' OR judged.updated_at >= :skipSince)
                ) marked
                """ + SONG_BY_ID.formatted("marked.song_id"), judged(userId, skipSince), (rs, row) -> song(rs));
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

    // CANDIDATE_SONG이 쓰는 값
    private MapSqlParameterSource judged(Long userId, LocalDateTime skipSince) {
        return new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("skipSince", Timestamp.valueOf(skipSince))
                .addValue("seasonal", LocalDate.now(clock).getMonthValue() >= SEASON_START_MONTH);
    }

    private MapSqlParameterSource judged(Long userId, LocalDateTime skipSince, Collection<Long> known) {
        return judged(userId, skipSince).addValue("known", known.toArray(Long[]::new), Types.ARRAY);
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
                (Long) rs.getObject("itunes_artist_id"), rs.getString("genre"));
    }
}
