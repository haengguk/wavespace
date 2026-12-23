package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ArtistCandidateOrigin;
import io.github.haengguk.wavespace.models.CandidateRejectReason;
import io.github.haengguk.wavespace.models.SubgenreOrigin;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

// 자동으로 모을 아티스트 후보와 하위 장르. 여러 줄을 한 번에 넣고 조건부로 갱신하므로 네이티브 SQL
@Repository
public class ArtistCandidateRepository {

    private static final int NAME_LIMIT = 255;

    private record SourceCheck(String source, LocalDateTime checkedAt) {
    }

    // rejected면 이름만으로 이미 거른 후보
    public record NewCandidate(long itunesArtistId, String name, ArtistCandidateOrigin origin, boolean domestic,
            String musicbrainzId, boolean rejected) {
    }

    public record DueCandidate(long id, long itunesArtistId, String name, boolean domestic, String musicbrainzId) {
    }

    // 비슷한 아티스트 목록에 이름만 있는 팀
    public record UnlinkedName(String musicbrainzId, String name) {
    }

    // 이름만 있는 후보와, 그 후보를 비슷하다고 적은 아티스트들의 대표곡 장르 하나. 대표곡이 없으면 genre는 null
    public record UnlinkedGenre(DueCandidate candidate, String genre, int tracks) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public ArtistCandidateRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // 출처 이름마다 마지막으로 읽은 시각. 한 번도 읽지 않은 출처는 없음
    public Map<String, LocalDateTime> findSourceChecks() {
        return jdbc.query("SELECT source, checked_at FROM artist_candidate_sources",
                        (rs, row) -> new SourceCheck(rs.getString("source"),
                                rs.getTimestamp("checked_at").toLocalDateTime()))
                .stream().collect(Collectors.toMap(SourceCheck::source, SourceCheck::checkedAt));
    }

    public void markSourceChecked(String source, LocalDateTime checkedAt) {
        jdbc.update("""
                INSERT INTO artist_candidate_sources (source, checked_at) VALUES (:source, :checkedAt)
                ON CONFLICT (source) DO UPDATE SET checked_at = EXCLUDED.checked_at
                """, new MapSqlParameterSource("source", source).addValue("checkedAt", Timestamp.valueOf(checkedAt)));
    }

    // 비슷한 아티스트로 나왔지만 우리에게 없는 팀. 여러 아티스트의 목록에 나온 순.
    // 같은 MBID의 후보나 아티스트가 이미 있으면 다시 물어도 새로 알 것이 없어 제외
    public List<UnlinkedName> findUnlinkedNames(int minMentions, int limit) {
        return jdbc.query("""
                SELECT link.similar_mbid, MIN(link.similar_name) AS name
                FROM artist_similars link
                WHERE link.similar_artist_id IS NULL
                  AND NOT EXISTS (SELECT 1 FROM artist_candidates candidate
                                  WHERE candidate.musicbrainz_id = link.similar_mbid)
                  AND NOT EXISTS (SELECT 1 FROM artists artist WHERE artist.musicbrainz_id = link.similar_mbid)
                GROUP BY link.similar_mbid
                HAVING COUNT(*) >= :minMentions
                ORDER BY COUNT(*) DESC, link.similar_mbid
                LIMIT :limit
                """, new MapSqlParameterSource("minMentions", minMentions).addValue("limit", limit),
                (rs, row) -> new UnlinkedName(rs.getString("similar_mbid"), rs.getString("name")));
    }

    // 이미 등록된 아티스트와 아는 후보는 넣지 않음. 반환값은 새로 넣은 후보 수
    public int insertIfAbsent(List<NewCandidate> candidates, LocalDateTime foundAt) {
        Timestamp found = Timestamp.valueOf(foundAt);
        SqlParameterSource[] rows = candidates.stream()
                .map(candidate -> known(candidate)
                        .addValue("name", cut(candidate.name()))
                        .addValue("origin", candidate.origin().name())
                        .addValue("status", candidate.rejected() ? "REJECTED" : "PENDING")
                        .addValue("rejectReason", candidate.rejected() ? CandidateRejectReason.NAME.name() : null)
                        .addValue("foundAt", found)
                        .addValue("checkedAt", candidate.rejected() ? found : null))
                .toArray(SqlParameterSource[]::new);
        return Arrays.stream(jdbc.batchUpdate("""
                INSERT INTO artist_candidates (itunes_artist_id, name, origin, domestic, musicbrainz_id, status,
                                               reject_reason, found_at, checked_at)
                SELECT :itunesArtistId, :name, :origin, :domestic, CAST(:musicbrainzId AS VARCHAR), :status,
                       CAST(:rejectReason AS VARCHAR), :foundAt, CAST(:checkedAt AS TIMESTAMP)
                WHERE NOT EXISTS (SELECT 1 FROM artists artist WHERE artist.itunes_artist_id = :itunesArtistId)
                ON CONFLICT (itunes_artist_id) DO NOTHING
                """, rows)).sum();
    }

    // 다른 출처에서 다시 나온 후보는 먼저 알게 된 값을 두고 국내 여부와 MBID만 보탬
    public void enrich(List<NewCandidate> candidates) {
        jdbc.batchUpdate("""
                UPDATE artist_candidates
                SET domestic = domestic OR :domestic,
                    musicbrainz_id = COALESCE(musicbrainz_id, CAST(:musicbrainzId AS VARCHAR))
                WHERE itunes_artist_id = :itunesArtistId
                  AND ((:domestic AND NOT domestic)
                       OR (musicbrainz_id IS NULL AND CAST(:musicbrainzId AS VARCHAR) IS NOT NULL))
                """, candidates.stream().map(ArtistCandidateRepository::known).toArray(SqlParameterSource[]::new));
    }

    private static MapSqlParameterSource known(NewCandidate candidate) {
        return new MapSqlParameterSource()
                .addValue("itunesArtistId", candidate.itunesArtistId())
                .addValue("domestic", candidate.domestic())
                .addValue("musicbrainzId", candidate.musicbrainzId());
    }

    // 판단할 차례인 후보. 대기 중인 후보, 곡이 모자라 빠진 지 오래된 후보, 거른 뒤에 허용 목록에 오른 후보.
    // 응답에서 빠져 미룬 후보는 그 시각부터 다시 줄을 섬. 그 사이 다른 경로로 등록된 아티스트는 제외
    public List<DueCandidate> findDue(boolean domestic, LocalDateTime tooFewSongsBefore,
            Collection<Long> allowedItunesArtistIds, int limit) {
        if (limit <= 0) {
            return List.of();
        }
        return jdbc.query("""
                SELECT candidate.id, candidate.itunes_artist_id, candidate.name, candidate.domestic,
                       candidate.musicbrainz_id
                FROM artist_candidates candidate
                WHERE candidate.domestic = :domestic
                  AND (candidate.status = 'PENDING'
                       OR (candidate.reject_reason = 'TOO_FEW_SONGS' AND candidate.checked_at < :tooFewSongsBefore)
                       OR (candidate.reject_reason IN ('NAME', 'GENRE')
                           AND candidate.itunes_artist_id IN (:allowed)))
                  AND NOT EXISTS (SELECT 1 FROM artists artist
                                  WHERE artist.itunes_artist_id = candidate.itunes_artist_id)
                ORDER BY COALESCE(candidate.checked_at, candidate.found_at), candidate.id
                LIMIT :limit
                """, new MapSqlParameterSource("domestic", domestic)
                        .addValue("tooFewSongsBefore", Timestamp.valueOf(tooFewSongsBefore))
                        .addValue("allowed", allowedItunesArtistIds.isEmpty() ? List.of(-1L) : allowedItunesArtistIds)
                        .addValue("limit", limit),
                ArtistCandidateRepository::dueCandidate);
    }

    // 이 하위 장르들의 후보 가운데 아직 조회한 적 없는 후보.
    // 후보 ID는 피드 순위대로 매겨지므로 하위 장르마다 앞 순위부터 번갈아 나옴.
    // 조회에 실패하거나 응답에서 빠진 후보까지 앞에 두면 매번 같은 자리에서 멈추므로 findDue의 차례를 기다림
    public List<DueCandidate> findUntriedBySubgenres(Collection<Integer> subgenreIds, int limit) {
        if (limit <= 0 || subgenreIds.isEmpty()) {
            return List.of();
        }
        return jdbc.query("""
                SELECT id, itunes_artist_id, name, domestic, musicbrainz_id
                FROM (SELECT candidate.id, candidate.itunes_artist_id, candidate.name, candidate.domestic,
                             candidate.musicbrainz_id,
                             ROW_NUMBER() OVER (PARTITION BY subgenre.subgenre_id ORDER BY candidate.id) AS place
                      FROM artist_candidates candidate
                      JOIN artist_subgenres subgenre ON subgenre.itunes_artist_id = candidate.itunes_artist_id
                                                    AND subgenre.subgenre_id IN (:subgenreIds)
                      WHERE candidate.status = 'PENDING' AND candidate.checked_at IS NULL
                        AND NOT EXISTS (SELECT 1 FROM artists artist
                                        WHERE artist.itunes_artist_id = candidate.itunes_artist_id)) ranked
                GROUP BY id, itunes_artist_id, name, domestic, musicbrainz_id
                ORDER BY MIN(place), id
                LIMIT :limit
                """, new MapSqlParameterSource("subgenreIds", subgenreIds).addValue("limit", limit),
                ArtistCandidateRepository::dueCandidate);
    }

    // 이 아티스트들 가운데 아직 조회한 적 없는 후보
    public List<DueCandidate> findUntried(Collection<Long> itunesArtistIds) {
        if (itunesArtistIds.isEmpty()) {
            return List.of();
        }
        return jdbc.query("""
                SELECT candidate.id, candidate.itunes_artist_id, candidate.name, candidate.domestic,
                       candidate.musicbrainz_id
                FROM artist_candidates candidate
                WHERE candidate.itunes_artist_id IN (:itunesArtistIds)
                  AND candidate.status = 'PENDING' AND candidate.checked_at IS NULL
                  AND NOT EXISTS (SELECT 1 FROM artists artist
                                  WHERE artist.itunes_artist_id = candidate.itunes_artist_id)
                """, new MapSqlParameterSource("itunesArtistIds", itunesArtistIds),
                ArtistCandidateRepository::dueCandidate);
    }

    // 비슷한 아티스트 목록에 이름만 있는 해외 후보 가운데 아직 조회한 적 없는 후보. 여러 목록에 나온 순.
    // 다른 출처에서 먼저 찾은 후보도 있어 출처가 아니라 MBID로 확인
    public List<UnlinkedGenre> findUntriedUnlinked(int minMentions) {
        return jdbc.query("""
                WITH unlinked AS (
                    SELECT candidate.id, candidate.itunes_artist_id, candidate.name, candidate.domestic,
                           candidate.musicbrainz_id, COUNT(*) AS mentions
                    FROM artist_candidates candidate
                    JOIN artist_similars link ON link.similar_mbid = candidate.musicbrainz_id
                                             AND link.similar_artist_id IS NULL
                    WHERE candidate.status = 'PENDING' AND candidate.checked_at IS NULL AND NOT candidate.domestic
                      AND NOT EXISTS (SELECT 1 FROM artists artist
                                      WHERE artist.itunes_artist_id = candidate.itunes_artist_id)
                    GROUP BY candidate.id
                    HAVING COUNT(*) >= :minMentions)
                SELECT unlinked.id, unlinked.itunes_artist_id, unlinked.name, unlinked.domestic,
                       unlinked.musicbrainz_id, song.genre, COUNT(song.id) AS tracks
                FROM unlinked
                JOIN artist_similars link ON link.similar_mbid = unlinked.musicbrainz_id
                                         AND link.similar_artist_id IS NULL
                LEFT JOIN artist_dig_tracks track ON track.artist_id = link.artist_id
                LEFT JOIN songs song ON song.id = track.song_id
                GROUP BY unlinked.id, unlinked.itunes_artist_id, unlinked.name, unlinked.domestic,
                         unlinked.musicbrainz_id, unlinked.mentions, song.genre
                ORDER BY unlinked.mentions DESC, unlinked.id
                """, new MapSqlParameterSource("minMentions", minMentions),
                (rs, row) -> new UnlinkedGenre(dueCandidate(rs, row), rs.getString("genre"), rs.getInt("tracks")));
    }

    // 이름·장르로 걸렀던 후보를 아직 조회한 적 없는 상태로
    public void reopenFiltered(Collection<Long> itunesArtistIds) {
        if (itunesArtistIds.isEmpty()) {
            return;
        }
        jdbc.update("""
                UPDATE artist_candidates
                SET status = 'PENDING', reject_reason = NULL, miss_count = 0, checked_at = NULL
                WHERE itunes_artist_id IN (:itunesArtistIds) AND reject_reason IN ('NAME', 'GENRE')
                """, new MapSqlParameterSource("itunesArtistIds", itunesArtistIds));
    }

    private static DueCandidate dueCandidate(ResultSet rs, int row) throws SQLException {
        return new DueCandidate(rs.getLong("id"), rs.getLong("itunes_artist_id"), rs.getString("name"),
                rs.getBoolean("domestic"), rs.getString("musicbrainz_id"));
    }

    public void accept(long id, LocalDateTime checkedAt) {
        jdbc.update("""
                UPDATE artist_candidates
                SET status = 'ACCEPTED', reject_reason = NULL, miss_count = 0, checked_at = :checkedAt
                WHERE id = :id
                """, new MapSqlParameterSource("id", id).addValue("checkedAt", Timestamp.valueOf(checkedAt)));
    }

    public void reject(long id, CandidateRejectReason reason, LocalDateTime checkedAt) {
        jdbc.update("""
                UPDATE artist_candidates
                SET status = 'REJECTED', reject_reason = :reason, miss_count = 0, checked_at = :checkedAt
                WHERE id = :id
                """, new MapSqlParameterSource("id", id)
                .addValue("reason", reason.name())
                .addValue("checkedAt", Timestamp.valueOf(checkedAt)));
    }

    // 조회 응답에서 빠진 후보. maxMisses번 연속이면 제외하고, 그 전에는 줄 맨 뒤로
    public void recordMiss(long id, int maxMisses, LocalDateTime checkedAt) {
        jdbc.update("""
                UPDATE artist_candidates
                SET miss_count = miss_count + 1,
                    status = CASE WHEN miss_count + 1 >= :maxMisses THEN 'REJECTED' ELSE status END,
                    reject_reason = CASE WHEN miss_count + 1 >= :maxMisses THEN 'NOT_FOUND' ELSE reject_reason END,
                    checked_at = :checkedAt
                WHERE id = :id
                """, new MapSqlParameterSource("id", id)
                .addValue("maxMisses", maxMisses)
                .addValue("checkedAt", Timestamp.valueOf(checkedAt)));
    }

    // 조회 자체가 실패한 후보. 빠진 횟수는 세지 않고 줄 맨 뒤로
    public void postpone(long id, LocalDateTime failedAt) {
        jdbc.update("UPDATE artist_candidates SET checked_at = :failedAt WHERE id = :id",
                new MapSqlParameterSource("id", id).addValue("failedAt", Timestamp.valueOf(failedAt)));
    }

    // 이미 아는 하위 장르는 먼저 알게 된 출처를 유지
    public void addSubgenres(Collection<Long> itunesArtistIds, Collection<Integer> subgenreIds,
            SubgenreOrigin origin) {
        if (itunesArtistIds.isEmpty() || subgenreIds.isEmpty()) {
            return;
        }
        jdbc.batchUpdate("""
                INSERT INTO artist_subgenres (itunes_artist_id, subgenre_id, origin)
                VALUES (:itunesArtistId, :subgenreId, :origin)
                ON CONFLICT (itunes_artist_id, subgenre_id) DO NOTHING
                """, itunesArtistIds.stream()
                .flatMap(itunesArtistId -> subgenreIds.stream().map(subgenreId -> new MapSqlParameterSource()
                        .addValue("itunesArtistId", itunesArtistId)
                        .addValue("subgenreId", subgenreId)
                        .addValue("origin", origin.name())))
                .toArray(SqlParameterSource[]::new));
    }

    private static String cut(String name) {
        return name.length() <= NAME_LIMIT ? name : name.substring(0, NAME_LIMIT);
    }
}
