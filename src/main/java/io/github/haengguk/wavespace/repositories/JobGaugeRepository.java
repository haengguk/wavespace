package io.github.haengguk.wavespace.repositories;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

// 작업 화면의 지표. 작업이 남긴 상태(밀린 양·마지막 수집 시각)를 테이블에서 바로 셈
@Repository
public class JobGaugeRepository {

    public record ChartFetch(String country, String chartType, LocalDateTime fetchedAt) {
    }

    public record SongCatalog(long stale, long unavailable, long removed) {
    }

    public record AlbumReleases(long unknownDate, long recent) {
    }

    public record ArtistLookups(long imagePending, long withoutMusicbrainzId) {
    }

    public record ConcertBacklog(LocalDate cursorDate, long detailPending, long suggestedLinks) {
    }

    public record DigPool(long artistsFound, long tracks) {
    }

    public record WeeklyDigs(long total, long batch) {
    }

    public record TasteNeighbors(long pairs, long users) {
    }

    public record SongVersions(long groups, long songs) {
    }

    // 끝난 실행 하나. 걸린 시간은 끝 시각이 없으면 null
    public record RunMark(String job, String status, Long seconds) {
    }

    public record RunCounts(String job, long succeeded, long partial, long failed, long skipped) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public JobGaugeRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<ChartFetch> latestChartFetches() {
        return jdbc.query("""
                SELECT country, chart_type, MAX(fetched_at) AS fetched_at
                FROM chart_entries
                GROUP BY country, chart_type
                ORDER BY country, chart_type DESC
                """, (rs, row) -> new ChartFetch(rs.getString("country"), rs.getString("chart_type"),
                rs.getTimestamp("fetched_at").toLocalDateTime()));
    }

    // 재검증 대상과 같은 조건(iTunes ID가 있고 내리지 않은 곡)
    public SongCatalog songCatalog(LocalDateTime staleBefore) {
        return jdbc.queryForObject("""
                SELECT
                    COALESCE(SUM(CASE WHEN itunes_track_id IS NOT NULL AND catalog_status <> 'REMOVED'
                        AND (metadata_checked_at IS NULL OR metadata_checked_at < :staleBefore) THEN 1 ELSE 0 END), 0)
                        AS stale,
                    COALESCE(SUM(CASE WHEN catalog_status = 'UNAVAILABLE' THEN 1 ELSE 0 END), 0) AS unavailable,
                    COALESCE(SUM(CASE WHEN catalog_status = 'REMOVED' THEN 1 ELSE 0 END), 0) AS removed
                FROM songs
                """, new MapSqlParameterSource("staleBefore", Timestamp.valueOf(staleBefore)),
                (rs, row) -> new SongCatalog(rs.getLong("stale"), rs.getLong("unavailable"), rs.getLong("removed")));
    }

    public AlbumReleases albumReleases(LocalDate recentSince) {
        return jdbc.queryForObject("""
                SELECT
                    COALESCE(SUM(CASE WHEN release_date IS NULL AND catalog_status = 'ACTIVE' THEN 1 ELSE 0 END), 0)
                        AS unknown_date,
                    COALESCE(SUM(CASE WHEN release_date >= :since THEN 1 ELSE 0 END), 0) AS recent
                FROM albums
                """, new MapSqlParameterSource("since", Date.valueOf(recentSince)),
                (rs, row) -> new AlbumReleases(rs.getLong("unknown_date"), rs.getLong("recent")));
    }

    public ArtistLookups artistLookups() {
        return jdbc.queryForObject("""
                SELECT
                    COALESCE(SUM(CASE WHEN image_status = 'PENDING' THEN 1 ELSE 0 END), 0) AS image_pending,
                    COALESCE(SUM(CASE WHEN musicbrainz_id IS NULL THEN 1 ELSE 0 END), 0) AS without_mbid
                FROM artists
                """, new MapSqlParameterSource(),
                (rs, row) -> new ArtistLookups(rs.getLong("image_pending"), rs.getLong("without_mbid")));
    }

    public record CatalogExpansion(long artistsFound, long pending, long pendingDomestic, long similarPending) {
    }

    public CatalogExpansion catalogExpansion() {
        return jdbc.queryForObject("""
                SELECT
                    (SELECT COUNT(*) FROM artists WHERE dig_status = 'FOUND') AS artists_found,
                    (SELECT COUNT(*) FROM artists
                     WHERE musicbrainz_id IS NOT NULL AND similar_status = 'PENDING') AS similar_pending,
                    COUNT(*) AS pending,
                    COUNT(*) FILTER (WHERE candidate.domestic) AS pending_domestic
                FROM artist_candidates candidate
                WHERE candidate.status = 'PENDING'
                  AND NOT EXISTS (SELECT 1 FROM artists artist
                                  WHERE artist.itunes_artist_id = candidate.itunes_artist_id)
                """, new MapSqlParameterSource(),
                (rs, row) -> new CatalogExpansion(rs.getLong("artists_found"), rs.getLong("pending"),
                        rs.getLong("pending_domestic"), rs.getLong("similar_pending")));
    }

    public DigPool digPool() {
        return jdbc.queryForObject("""
                SELECT
                    (SELECT COUNT(*) FROM artists WHERE dig_status = 'FOUND') AS artists_found,
                    (SELECT COUNT(*) FROM artist_dig_tracks) AS tracks
                """, new MapSqlParameterSource(),
                (rs, row) -> new DigPool(rs.getLong("artists_found"), rs.getLong("tracks")));
    }

    // 이번 주 묶음 수와 그 가운데 배치가 만든 수. 나머지는 이번 주 탭을 열어 만든 묶음
    public WeeklyDigs weeklyDigs(LocalDate weekStart) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS total,
                       COALESCE(SUM(CASE WHEN created_by = 'BATCH' THEN 1 ELSE 0 END), 0) AS batch
                FROM weekly_digs
                WHERE week_start = :weekStart
                """, new MapSqlParameterSource("weekStart", Date.valueOf(weekStart)),
                (rs, row) -> new WeeklyDigs(rs.getLong("total"), rs.getLong("batch")));
    }

    // 쌍마다 두 줄이라 줄 수의 절반이 쌍 수
    public TasteNeighbors tasteNeighbors() {
        return jdbc.queryForObject("""
                SELECT COUNT(*) / 2 AS pairs, COUNT(DISTINCT user_id) AS users FROM taste_neighbors
                """, new MapSqlParameterSource(),
                (rs, row) -> new TasteNeighbors(rs.getLong("pairs"), rs.getLong("users")));
    }

    public SongVersions songVersions() {
        return jdbc.queryForObject("""
                SELECT COUNT(DISTINCT version_group_id) AS groups, COUNT(*) AS songs
                FROM songs WHERE version_group_id IS NOT NULL
                """, new MapSqlParameterSource(),
                (rs, row) -> new SongVersions(rs.getLong("groups"), rs.getLong("songs")));
    }

    // 상세 대기는 동기화가 상세를 받는 범위(지난 pastDays일 이후에 끝나는 공연)만
    public ConcertBacklog concertBacklog(String cursorName, LocalDate endingSince) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("cursor", cursorName)
                .addValue("since", Date.valueOf(endingSince));
        List<Date> cursor = jdbc.queryForList(
                "SELECT cursor_date FROM external_sync_cursors WHERE name = :cursor", params, Date.class);
        Long pending = jdbc.queryForObject("""
                SELECT COUNT(*) FROM concerts
                WHERE detail_fetched_at IS NULL AND catalog_status <> 'REMOVED' AND end_date >= :since
                """, params, Long.class);
        Long suggested = jdbc.queryForObject(
                "SELECT COUNT(*) FROM concert_artists WHERE status = 'SUGGESTED'", params, Long.class);
        return new ConcertBacklog(cursor.isEmpty() ? null : cursor.get(0).toLocalDate(),
                pending == null ? 0 : pending, suggested == null ? 0 : suggested);
    }

    // 작업마다 끝난 실행의 최근 limit회. 오래된 것부터라 상태 띠·걸린 시간 추이를 그대로 그림
    public List<RunMark> recentRunMarks(int limit) {
        return jdbc.query("""
                SELECT job, status, CAST(EXTRACT(EPOCH FROM (finished_at - started_at)) AS BIGINT) AS seconds
                FROM (SELECT job, status, started_at, finished_at, id,
                             ROW_NUMBER() OVER (PARTITION BY job ORDER BY started_at DESC, id DESC) AS rn
                      FROM job_runs WHERE status <> 'RUNNING') r
                WHERE rn <= :limit
                ORDER BY job, started_at, id
                """, new MapSqlParameterSource("limit", limit), (rs, row) -> {
            long seconds = rs.getLong("seconds");
            return new RunMark(rs.getString("job"), rs.getString("status"), rs.wasNull() ? null : seconds);
        });
    }

    // 작업마다 since 이후 시작한 실행의 결과별 횟수. 실행 기록이 없는 작업은 빠짐
    public Map<String, RunCounts> runCountsSince(LocalDateTime since) {
        return jdbc.query("""
                SELECT job,
                       COUNT(*) FILTER (WHERE status = 'SUCCEEDED') AS succeeded,
                       COUNT(*) FILTER (WHERE status = 'PARTIAL') AS partial,
                       COUNT(*) FILTER (WHERE status = 'FAILED') AS failed,
                       COUNT(*) FILTER (WHERE status = 'SKIPPED') AS skipped
                FROM job_runs WHERE started_at >= :since AND status <> 'RUNNING'
                GROUP BY job
                """, new MapSqlParameterSource("since", Timestamp.valueOf(since)),
                (rs, row) -> new RunCounts(rs.getString("job"), rs.getLong("succeeded"), rs.getLong("partial"),
                        rs.getLong("failed"), rs.getLong("skipped")))
                .stream().collect(Collectors.toMap(RunCounts::job, Function.identity()));
    }
}
