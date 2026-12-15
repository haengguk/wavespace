package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.time.LocalDate;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

// V48 주간 디깅 묶음이 사용자·주당 하나이고, 항목의 순서·곡 겹침과 연쇄 삭제·근거 비우기 규칙을 지키는지 확인
class WeeklyDigMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");
    private static final LocalDate WEEK = LocalDate.of(2026, 12, 14);
    private static final String INSERT_DIG = """
            INSERT INTO weekly_digs (user_id, week_start, created_by, created_at)
            VALUES (?, ?, ?, LOCALTIMESTAMP)
            """;
    private static final String INSERT_ITEM = """
            INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source)
            VALUES (?, ?, ?, 'GENRE_TOP')
            """;

    @Test
    void 묶음은_사용자_주당_하나이고_지우면_항목도_함께_지워진다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres).migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            long digger = user(jdbc, "digger");
            long other = user(jdbc, "other");
            long dig = weeklyDig(jdbc, digger, WEEK, "BATCH");

            assertThatCode(() -> jdbc.update(INSERT_DIG, digger, WEEK, "OPEN"))
                    .hasMessageContaining("uk_weekly_digs_user_week");
            assertThatCode(() -> jdbc.update(INSERT_DIG, digger, WEEK.plusWeeks(1), "ADMIN"))
                    .hasMessageContaining("ck_weekly_digs_created_by");
            // 배치와 탭 열기가 동시에 만들면 먼저 저장된 묶음만 남음
            assertThat(jdbc.update("""
                    INSERT INTO weekly_digs (user_id, week_start, created_by, created_at)
                    VALUES (?, ?, 'OPEN', LOCALTIMESTAMP)
                    ON CONFLICT (user_id, week_start) DO NOTHING
                    """, digger, WEEK)).isZero();
            weeklyDig(jdbc, digger, WEEK.plusWeeks(1), "OPEN");
            long otherDig = weeklyDig(jdbc, other, WEEK, "BATCH");

            long first = song(jdbc, 9481001L);
            long last = song(jdbc, 9481002L);
            jdbc.update(INSERT_ITEM, dig, 1, first);
            jdbc.update(INSERT_ITEM, dig, 20, last);
            assertThatCode(() -> jdbc.update(INSERT_ITEM, dig, 21, song(jdbc, 9481003L)))
                    .hasMessageContaining("ck_weekly_dig_items_position");
            assertThatCode(() -> jdbc.update(INSERT_ITEM, dig, 0, song(jdbc, 9481004L)))
                    .hasMessageContaining("ck_weekly_dig_items_position");
            assertThatCode(() -> jdbc.update(INSERT_ITEM, dig, 1, song(jdbc, 9481005L)))
                    .hasMessageContaining("uk_weekly_dig_items_position");
            assertThatCode(() -> jdbc.update(INSERT_ITEM, dig, 2, first))
                    .hasMessageContaining("uk_weekly_dig_items_song");
            // 같은 곡이 다른 사람의 묶음에는 들어갈 수 있음
            jdbc.update(INSERT_ITEM, otherDig, 1, first);

            jdbc.update("DELETE FROM weekly_digs WHERE id = ?", dig);

            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM weekly_dig_items WHERE weekly_dig_id = ?",
                    Integer.class, dig)).isZero();
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM weekly_dig_items", Integer.class)).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM songs WHERE id IN (?, ?)", Integer.class,
                    first, last)).isEqualTo(2);
        }
    }

    @Test
    void 근거의_아티스트_사람_리스트가_지워지면_항목은_남고_근거만_비워진다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres).migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            long digger = user(jdbc, "digger");
            long friend = user(jdbc, "friend");
            long curator = user(jdbc, "curator");
            long seed = jdbc.queryForObject("INSERT INTO artists (itunes_artist_id, name) "
                    + "VALUES (948201, '시드 가수') RETURNING id", Long.class);
            long list = jdbc.queryForObject("INSERT INTO lists (user_id, title, created_at, updated_at) "
                    + "VALUES (?, '새벽 산책', LOCALTIMESTAMP, LOCALTIMESTAMP) RETURNING id", Long.class, curator);
            long dig = weeklyDig(jdbc, digger, WEEK, "BATCH");

            jdbc.update("""
                    INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source, seed_artist_id, seed_kind,
                                                  rating_half)
                    VALUES (?, 1, ?, 'SIMILAR_ARTIST', ?, 'RATING', 9)
                    """, dig, song(jdbc, 9482001L), seed);
            jdbc.update("""
                    INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source, via_user_id,
                                                  via_user_count, rating_half)
                    VALUES (?, 2, ?, 'FRIEND_RATING', ?, 3, 9)
                    """, dig, song(jdbc, 9482002L), friend);
            jdbc.update("""
                    INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source, via_list_id)
                    VALUES (?, 3, ?, 'LIST_NEIGHBOR', ?)
                    """, dig, song(jdbc, 9482003L), list);
            jdbc.update("""
                    INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source, genre)
                    VALUES (?, 4, ?, 'GENRE_TOP', 'JAZZ')
                    """, dig, song(jdbc, 9482004L));

            jdbc.update("DELETE FROM artists WHERE id = ?", seed);
            jdbc.update("DELETE FROM users WHERE id = ?", friend);
            jdbc.update("DELETE FROM lists WHERE id = ?", list);

            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM weekly_dig_items WHERE weekly_dig_id = ?",
                    Integer.class, dig)).isEqualTo(4);
            assertThat(jdbc.queryForObject("""
                    SELECT COUNT(*) FROM weekly_dig_items
                    WHERE seed_artist_id IS NOT NULL OR via_user_id IS NOT NULL OR via_list_id IS NOT NULL
                    """, Integer.class)).isZero();
            // 사람이 비워져도 인원과 별점, 소스는 고를 당시 값 그대로
            Map<String, Object> friendItem = jdbc.queryForMap(
                    "SELECT source, via_user_count, rating_half FROM weekly_dig_items WHERE position = 2");
            assertThat(friendItem.get("source")).isEqualTo("FRIEND_RATING");
            assertThat(((Number) friendItem.get("via_user_count")).intValue()).isEqualTo(3);
            assertThat(((Number) friendItem.get("rating_half")).intValue()).isEqualTo(9);
        }
    }

    private long user(JdbcTemplate jdbc, String username) {
        return jdbc.queryForObject("INSERT INTO users (username, password, created_at, signup_method) "
                + "VALUES (?, 'hash', LOCALTIMESTAMP, 'PASSWORD') RETURNING id", Long.class, username);
    }

    private long weeklyDig(JdbcTemplate jdbc, long userId, LocalDate weekStart, String createdBy) {
        return jdbc.queryForObject("""
                INSERT INTO weekly_digs (user_id, week_start, created_by, created_at)
                VALUES (?, ?, ?, LOCALTIMESTAMP) RETURNING id
                """, Long.class, userId, weekStart, createdBy);
    }

    private long song(JdbcTemplate jdbc, long itunesTrackId) {
        return jdbc.queryForObject("INSERT INTO songs (itunes_track_id, title, release_year, like_count, "
                + "average_rating, review_count) VALUES (?, '곡', 2020, 0, 0, 0) RETURNING id", Long.class,
                itunesTrackId);
    }

    private JdbcTemplate jdbc(PostgreSQLContainer<?> postgres) {
        return new JdbcTemplate(new DriverManagerDataSource(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword()));
    }

    private Flyway flyway(PostgreSQLContainer<?> postgres) {
        return Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration")
                .target("48")
                .load();
    }
}
