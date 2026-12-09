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

// 주간 디깅 묶음과 항목. 같은 주 묶음은 (사용자, 주) 유니크와 ON CONFLICT로 하나만 남기는 쓰기라 네이티브 SQL
@Repository
public class WeeklyDigRepository {

    public record WeeklyDigRow(Long id, LocalDate weekStart, int total) {
    }

    // 항목 한 줄. 시드 아티스트는 iTunes 아티스트 ID로 받아 저장 때 artists.id로 바꿈
    public record ItemRow(int position, Long songId, String source, Long seedItunesArtistId, String seedKind,
            Integer ratingHalf, Long viaUserId, Integer viaUserCount, Long viaListId, String genre) {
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
                        .addValue("genre", item.genre(), Types.VARCHAR))
                .toArray(SqlParameterSource[]::new);
        jdbc.batchUpdate("""
                INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source, seed_artist_id, seed_kind,
                                              rating_half, via_user_id, via_user_count, via_list_id, genre)
                VALUES (:digId, :position, :songId, :source,
                        (SELECT artist.id FROM artists artist WHERE artist.itunes_artist_id = :seedItunesArtistId),
                        :seedKind, :ratingHalf, :viaUserId, :viaUserCount, :viaListId, :genre)
                """, batch);
    }
}
