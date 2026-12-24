package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

// 주간 디깅 묶음과 항목. 같은 주 묶음은 (사용자, 주) 유니크와 ON CONFLICT로 하나만 남기는 쓰기이고
// 조회도 리뷰·판단 기록과 합쳐 상태를 계산하는 집계라 네이티브 SQL
@Repository
public class WeeklyDigRepository {

    public record WeeklyDigRow(Long id, LocalDate weekStart, int total) {
    }

    // 항목 한 줄. 시드 아티스트는 iTunes 아티스트 ID로 받아 저장 때 artists.id로 바꿈.
    // 레이블 종류와 이름은 함께 있거나 함께 비어 있음
    public record ItemRow(int position, Long songId, String source, Long seedItunesArtistId, String seedKind,
            Integer ratingHalf, Long viaUserId, Integer viaUserCount, Long viaListId, String genre,
            Integer subgenreId, String labelKind, String labelName) {
    }

    // 조회용 항목 한 줄. 근거의 이름·제목은 지금 값이고, 탈퇴한 사람·지워졌거나 비공개가 된 리스트·지워진 아티스트는 비어 있음.
    // rated는 내 리뷰가 있는지, action은 묶음이 만들어진 뒤에 남긴 디깅 판단(없으면 null)
    public record ItemStateRow(int position, Long songId, String source, String seedKind, Integer ratingHalf,
            Integer viaUserCount, String genre, Integer subgenreId, String labelKind, String labelName,
            String seedName, Long seedItunesArtistId, Long viaUserId,
            String viaUsername, Integer viaMatchPercent, Long viaListId, String viaListTitle, boolean rated,
            String action) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public WeeklyDigRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<WeeklyDigRow> find(Long userId, LocalDate weekStart) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("weekStart", Date.valueOf(weekStart));
        return jdbc.query("""
                SELECT dig.id, dig.week_start,
                       (SELECT COUNT(*) FROM weekly_dig_items item WHERE item.weekly_dig_id = dig.id) AS total
                FROM weekly_digs dig
                WHERE dig.user_id = :userId AND dig.week_start = :weekStart
                """, params, (rs, row) -> new WeeklyDigRow(rs.getLong("id"), rs.getDate("week_start").toLocalDate(),
                rs.getInt("total"))).stream().findFirst();
    }

    // 같은 주 묶음이 이미 있으면 넣지 않고 null. 동시에 들어온 다른 요청이 커밋하기 전이면 그 커밋을 기다림
    public Long insertIfAbsent(Long userId, LocalDate weekStart, WeeklyDigCreatedBy createdBy,
            LocalDateTime createdAt) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("userId", userId)
                .addValue("weekStart", Date.valueOf(weekStart))
                .addValue("createdBy", createdBy.name())
                .addValue("createdAt", Timestamp.valueOf(createdAt));
        List<Long> ids = jdbc.queryForList("""
                INSERT INTO weekly_digs (user_id, week_start, created_by, created_at)
                VALUES (:userId, :weekStart, :createdBy, :createdAt)
                ON CONFLICT (user_id, week_start) DO NOTHING
                RETURNING id
                """, params, Long.class);
        return ids.isEmpty() ? null : ids.get(0);
    }

    // 처음 연 시각만 남김. 다시 열어도 그대로
    public void markOpened(Long weeklyDigId, LocalDateTime openedAt) {
        jdbc.update("UPDATE weekly_digs SET first_opened_at = :openedAt WHERE id = :id AND first_opened_at IS NULL",
                new MapSqlParameterSource()
                        .addValue("id", weeklyDigId)
                        .addValue("openedAt", Timestamp.valueOf(openedAt)));
    }

    public List<ItemStateRow> findItems(Long weeklyDigId) {
        return jdbc.query("""
                SELECT item.position, item.song_id, item.source, item.seed_kind, item.rating_half, item.via_user_count,
                       item.genre, item.subgenre_id, item.label_kind, item.label_name,
                       seed.name AS seed_name, seed.itunes_artist_id AS seed_itunes_artist_id,
                       via.id AS via_user_id, via.username AS via_username, neighbor.match_percent AS via_match_percent,
                       list.id AS via_list_id, list.title AS via_list_title,
                       EXISTS (SELECT 1 FROM reviews mine JOIN songs version ON version.id = mine.song_id
                               WHERE mine.user_id = dig.user_id AND mine.deleted_at IS NULL
                                 AND (version.id = song.id OR version.version_group_id = song.version_group_id)) AS rated,
                       (SELECT judged.action FROM dig_feedback judged
                        WHERE judged.user_id = dig.user_id AND judged.song_id = item.song_id
                          AND judged.updated_at >= dig.created_at) AS action
                FROM weekly_dig_items item
                JOIN weekly_digs dig ON dig.id = item.weekly_dig_id
                JOIN songs song ON song.id = item.song_id
                LEFT JOIN artists seed ON seed.id = item.seed_artist_id
                LEFT JOIN users via ON via.id = item.via_user_id AND via.deleted_at IS NULL
                LEFT JOIN taste_neighbors neighbor ON item.source = 'TASTE_NEIGHBOR' AND neighbor.user_id = dig.user_id
                     AND neighbor.neighbor_id = via.id
                LEFT JOIN lists list ON list.id = item.via_list_id AND list.deleted_at IS NULL
                     AND list.is_private = FALSE
                WHERE item.weekly_dig_id = :digId
                ORDER BY item.position
                """, new MapSqlParameterSource("digId", weeklyDigId), (rs, row) -> new ItemStateRow(
                rs.getInt("position"), rs.getLong("song_id"), rs.getString("source"), rs.getString("seed_kind"),
                rs.getObject("rating_half", Integer.class),
                rs.getObject("via_user_count", Integer.class), rs.getString("genre"),
                rs.getObject("subgenre_id", Integer.class), rs.getString("label_kind"), rs.getString("label_name"),
                rs.getString("seed_name"), rs.getObject("seed_itunes_artist_id", Long.class),
                rs.getObject("via_user_id", Long.class), rs.getString("via_username"),
                rs.getObject("via_match_percent", Integer.class),
                rs.getObject("via_list_id", Long.class), rs.getString("via_list_title"),
                rs.getBoolean("rated"), rs.getString("action")));
    }

    // 배치 대상. 탈퇴·정지가 아니고 visitSince 이후 방문했으며 이번 주 묶음이 없는 회원을 최근 방문 순으로.
    // excludePending이면 이메일 인증 대기 계정(비밀번호 가입·미인증)도 뺌
    public List<Long> findBatchTargets(LocalDate weekStart, LocalDate visitSince, LocalDateTime now,
            boolean excludePending, int limit) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("weekStart", Date.valueOf(weekStart))
                .addValue("visitSince", Date.valueOf(visitSince))
                .addValue("now", Timestamp.valueOf(now))
                .addValue("excludePending", excludePending)
                .addValue("limit", limit);
        return jdbc.queryForList("""
                SELECT member.id
                FROM users member
                JOIN (SELECT visit.user_id, MAX(visit.visit_date) AS last_visit
                      FROM user_daily_visits visit
                      WHERE visit.visit_date >= :visitSince
                      GROUP BY visit.user_id) recent ON recent.user_id = member.id
                WHERE member.deleted_at IS NULL
                  AND (member.suspended_until IS NULL OR member.suspended_until <= :now)
                  AND NOT (:excludePending AND member.signup_method = 'PASSWORD'
                           AND member.email_verified_at IS NULL)
                  AND NOT EXISTS (SELECT 1 FROM weekly_digs dig
                                  WHERE dig.user_id = member.id AND dig.week_start = :weekStart)
                ORDER BY recent.last_visit DESC, member.id
                LIMIT :limit
                """, params, Long.class);
    }

    // 보관 기간이 지난 묶음. 항목은 연쇄 삭제
    public int deleteBefore(LocalDate weekStart) {
        return jdbc.update("DELETE FROM weekly_digs WHERE week_start < :weekStart",
                new MapSqlParameterSource("weekStart", Date.valueOf(weekStart)));
    }

    // 항목은 연쇄 삭제
    public int deleteAllByUserId(Long userId) {
        return jdbc.update("DELETE FROM weekly_digs WHERE user_id = :userId",
                new MapSqlParameterSource("userId", userId));
    }

    // 남의 묶음 근거에 적힌 사람만 비움. 탈퇴는 사용자 행을 지우지 않아 외래 키의 ON DELETE SET NULL이 동작하지 않음
    public int clearViaUser(Long userId) {
        return jdbc.update("UPDATE weekly_dig_items SET via_user_id = NULL WHERE via_user_id = :userId",
                new MapSqlParameterSource("userId", userId));
    }

    public void insertItems(Long weeklyDigId, List<ItemRow> items) {
        SqlParameterSource[] batch = items.stream()
                .map(item -> new MapSqlParameterSource()
                        .addValue("digId", weeklyDigId)
                        .addValue("position", item.position())
                        .addValue("songId", item.songId())
                        .addValue("source", item.source())
                        .addValue("seedItunesArtistId", item.seedItunesArtistId(), Types.BIGINT)
                        .addValue("seedKind", item.seedKind(), Types.VARCHAR)
                        .addValue("ratingHalf", item.ratingHalf(), Types.SMALLINT)
                        .addValue("viaUserId", item.viaUserId(), Types.BIGINT)
                        .addValue("viaUserCount", item.viaUserCount(), Types.SMALLINT)
                        .addValue("viaListId", item.viaListId(), Types.BIGINT)
                        .addValue("genre", item.genre(), Types.VARCHAR)
                        .addValue("subgenreId", item.subgenreId(), Types.INTEGER)
                        .addValue("labelKind", item.labelKind(), Types.VARCHAR)
                        .addValue("labelName", item.labelName(), Types.VARCHAR))
                .toArray(SqlParameterSource[]::new);
        jdbc.batchUpdate("""
                INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source, seed_artist_id, seed_kind,
                                              rating_half, via_user_id, via_user_count, via_list_id, genre, subgenre_id,
                                              label_kind, label_name)
                VALUES (:digId, :position, :songId, :source,
                        (SELECT artist.id FROM artists artist WHERE artist.itunes_artist_id = :seedItunesArtistId),
                        :seedKind, :ratingHalf, :viaUserId, :viaUserCount, :viaListId, :genre, :subgenreId,
                        :labelKind, :labelName)
                """, batch);
    }
}
