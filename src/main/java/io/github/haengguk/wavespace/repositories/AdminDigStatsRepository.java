package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto.SeedGroup;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto.SourceShare;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// 관리자 디깅 탭 집계. 묶음 곡의 상태는 사용자 화면과 같은 규칙(리뷰가 있으면 평가, 없으면 묶음을 만든 뒤의 판단)
@Repository
public class AdminDigStatsRepository {

    public record WeekProgress(long digs, long items, long judgedItems) {
    }

    public record Funnel(long received, long opened, long judged, long saved, long rated) {
    }

    public record SourceCount(String source, SeedGroup seedGroup, long total, long saved, long users) {

        public SourceShare toShare() {
            return new SourceShare(source, seedGroup, total, saved, users);
        }
    }

    // 묶음 곡마다 판단·담음·평가 여부. 리뷰는 지운 것만 빼고, 묶음보다 먼저 남긴 것과 같은 곡의 다른 판에 남긴 것도 평가로 셈
    private static final String ITEM_FLAGS = """
            SELECT dig.id AS dig_id, dig.first_opened_at,
                   (feedback.action IS NOT NULL OR review.reviewed) AS judged,
                   COALESCE(feedback.action = 'SAVE', FALSE) AS saved,
                   (COALESCE(feedback.action = 'RATE', FALSE) OR review.reviewed) AS rated
            FROM weekly_digs dig
            JOIN weekly_dig_items item ON item.weekly_dig_id = dig.id
            JOIN songs song ON song.id = item.song_id
            LEFT JOIN dig_feedback feedback ON feedback.user_id = dig.user_id AND feedback.song_id = item.song_id
                 AND feedback.updated_at >= dig.created_at
            CROSS JOIN LATERAL (
                SELECT EXISTS (SELECT 1 FROM reviews mine JOIN songs version ON version.id = mine.song_id
                               WHERE mine.user_id = dig.user_id AND mine.deleted_at IS NULL
                                 AND (version.id = song.id OR version.version_group_id = song.version_group_id))
                       AS reviewed) review
            """;

    private final NamedParameterJdbcTemplate jdbc;

    public AdminDigStatsRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public WeekProgress weekProgress(LocalDate weekStart) {
        return jdbc.queryForObject("""
                SELECT COUNT(DISTINCT dig_id) AS digs, COUNT(*) AS items,
                       COUNT(*) FILTER (WHERE judged) AS judged_items
                FROM (%s WHERE dig.week_start = :weekStart) flags
                """.formatted(ITEM_FLAGS), new MapSqlParameterSource("weekStart", Date.valueOf(weekStart)),
                (rs, row) -> new WeekProgress(rs.getLong("digs"), rs.getLong("items"), rs.getLong("judged_items")));
    }

    // 받음 → 열어 봄 → 1곡 이상 판단 → 1곡 이상 담음 → 1곡 이상 평가. 뒤 단계는 앞 단계를 모두 지난 묶음만
    public Funnel funnel(LocalDate fromWeek, LocalDate toWeek) {
        return jdbc.queryForObject("""
                SELECT COUNT(*) AS received,
                       COUNT(*) FILTER (WHERE opened) AS opened,
                       COUNT(*) FILTER (WHERE opened AND judged) AS judged,
                       COUNT(*) FILTER (WHERE opened AND judged AND saved) AS saved,
                       COUNT(*) FILTER (WHERE opened AND judged AND saved AND rated) AS rated
                FROM (SELECT dig_id,
                             (MAX(first_opened_at) IS NOT NULL OR BOOL_OR(judged)) AS opened,
                             BOOL_OR(judged) AS judged, BOOL_OR(saved) AS saved, BOOL_OR(rated) AS rated
                      FROM (%s WHERE dig.week_start BETWEEN :fromWeek AND :toWeek) flags
                      GROUP BY dig_id) digs
                """.formatted(ITEM_FLAGS), weeks(fromWeek, toWeek),
                (rs, row) -> new Funnel(rs.getLong("received"), rs.getLong("opened"), rs.getLong("judged"),
                        rs.getLong("saved"), rs.getLong("rated")));
    }

    public Map<String, Long> countDigsByCreatedBy(LocalDate fromWeek, LocalDate toWeek) {
        Map<String, Long> counts = new HashMap<>();
        jdbc.query("""
                SELECT created_by, COUNT(*) AS n FROM weekly_digs
                WHERE week_start BETWEEN :fromWeek AND :toWeek
                GROUP BY created_by
                """, weeks(fromWeek, toWeek), rs -> {
            counts.put(rs.getString("created_by"), rs.getLong("n"));
        });
        return counts;
    }

    public long countJudgements(LocalDateTime start, LocalDateTime end) {
        Long count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM dig_feedback WHERE updated_at >= :start AND updated_at < :end",
                range(start, end), Long.class);
        return count == null ? 0 : count;
    }

    // 판단별 버킷 시작 날짜별 수. 0인 버킷은 빠지므로 채우기는 호출한 쪽에서
    public Map<String, Map<LocalDate, Long>> countJudgementsByActionBucket(LocalDateTime start, LocalDateTime end,
            boolean weekly) {
        Map<String, Map<LocalDate, Long>> counts = new HashMap<>();
        jdbc.query("""
                SELECT action, CAST(date_trunc(CAST(:unit AS text), updated_at) AS DATE) AS bucket, COUNT(*) AS n
                FROM dig_feedback WHERE updated_at >= :start AND updated_at < :end
                GROUP BY 1, 2
                """, range(start, end).addValue("unit", weekly ? "week" : "day"), rs -> {
            counts.computeIfAbsent(rs.getString("action"), action -> new HashMap<>())
                    .put(rs.getObject("bucket", LocalDate.class), rs.getLong("n"));
        });
        return counts;
    }

    // 비슷한 아티스트는 담기에서 출발한 추천과 평가에서 출발한 추천을 견주도록 시드 종류로 나눔.
    // 같은 레이블·같은 장르는 국내 몫(담기·평가)과 아티스트 화면 디깅·직접 고르기 보충(구분 없음)을 나누는 용도
    public List<SourceCount> countJudgementsBySource(LocalDateTime start, LocalDateTime end) {
        return jdbc.query("""
                SELECT source, seed_group, COUNT(*) AS total, COUNT(*) FILTER (WHERE action = 'SAVE') AS saved,
                       COUNT(DISTINCT user_id) AS users
                FROM (SELECT user_id, source, action,
                             CASE WHEN source NOT IN ('SIMILAR_ARTIST', 'LABEL_MATE', 'GENRE_CATALOG') THEN NULL
                                  WHEN seed_kind = 'DIG_SAVE' THEN 'SAVED'
                                  WHEN seed_kind IN ('RATING', 'PICK', 'LISTEN_LATER') THEN 'RATED'
                                  ELSE 'ETC' END AS seed_group
                      FROM dig_feedback
                      WHERE updated_at >= :start AND updated_at < :end AND source IS NOT NULL) judged
                GROUP BY source, seed_group
                ORDER BY total DESC, source, seed_group
                """, range(start, end), (rs, row) -> {
            String seedGroup = rs.getString("seed_group");
            return new SourceCount(rs.getString("source"), seedGroup == null ? null : SeedGroup.valueOf(seedGroup),
                    rs.getLong("total"), rs.getLong("saved"), rs.getLong("users"));
        });
    }

    private static MapSqlParameterSource weeks(LocalDate fromWeek, LocalDate toWeek) {
        return new MapSqlParameterSource()
                .addValue("fromWeek", Date.valueOf(fromWeek))
                .addValue("toWeek", Date.valueOf(toWeek));
    }

    private static MapSqlParameterSource range(LocalDateTime start, LocalDateTime end) {
        return new MapSqlParameterSource()
                .addValue("start", Timestamp.valueOf(start))
                .addValue("end", Timestamp.valueOf(end));
    }
}
