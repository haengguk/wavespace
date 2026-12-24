package io.github.haengguk.wavespace;

import io.github.haengguk.wavespace.models.ArtistCandidateOrigin;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.Job;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.sql.Timestamp;
import java.util.EnumSet;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

// V56과 V61이 기존 기록을 그대로 둔 채 후보·하위 장르 표와 새 근거 칸을 더하고, 정해진 값만 받는지 확인
class CatalogExpansionMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");
    private static final String INSERT_CANDIDATE = "INSERT INTO artist_candidates "
            + "(itunes_artist_id, name, origin, domestic, found_at) VALUES (?, '후보', ?, TRUE, LOCALTIMESTAMP)";

    @Test
    void 이미_모은_유사_연결만_마친_것으로_보고_기존_판단과_주간_디깅은_그대로_둔다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "55").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            Timestamp checkedAt = Timestamp.valueOf("2026-12-10 05:15:00");
            jdbc.update("INSERT INTO artists (itunes_artist_id, name, similar_status, similar_checked_at) "
                    + "VALUES (956001, '모은 가수', 'FOUND', ?)", checkedAt);
            jdbc.update("INSERT INTO artists (itunes_artist_id, name) VALUES (956002, '대기 가수')");
            long digger = jdbc.queryForObject("INSERT INTO users (username, password, created_at, signup_method) "
                    + "VALUES ('expander', 'hash', LOCALTIMESTAMP, 'PASSWORD') RETURNING id", Long.class);
            long earlierSong = song(jdbc, 9560001L);
            jdbc.update("INSERT INTO dig_feedback (user_id, song_id, action, source, created_at, updated_at) "
                    + "VALUES (?, ?, 'SAVE', 'GENRE_TOP', LOCALTIMESTAMP, LOCALTIMESTAMP)", digger, earlierSong);
            long weekly = jdbc.queryForObject("INSERT INTO weekly_digs (user_id, week_start, created_by, created_at) "
                    + "VALUES (?, DATE '2026-12-14', 'OPEN', LOCALTIMESTAMP) RETURNING id", Long.class, digger);
            jdbc.update("INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source, genre) "
                    + "VALUES (?, 1, ?, 'GENRE_TOP', 'ROCK')", weekly, earlierSong);

            flyway(postgres, "56").migrate();

            assertThat(jdbc.queryForObject("SELECT similar_linked_at FROM artists WHERE itunes_artist_id = 956001",
                    Timestamp.class)).isEqualTo(checkedAt);
            assertThat(jdbc.queryForObject("SELECT similar_linked_at FROM artists WHERE itunes_artist_id = 956002",
                    Timestamp.class)).isNull();
            assertThat(jdbc.queryForMap("SELECT source, genre, subgenre_id, label_kind, label_name "
                    + "FROM weekly_dig_items")).containsEntry("source", "GENRE_TOP").containsEntry("genre", "ROCK")
                    .containsEntry("subgenre_id", null).containsEntry("label_kind", null)
                    .containsEntry("label_name", null);
            assertThat(jdbc.queryForObject("SELECT source FROM dig_feedback", String.class)).isEqualTo("GENRE_TOP");

            // 한 다리 건넌 아티스트는 V59부터
            for (DigSource source : EnumSet.complementOf(EnumSet.of(DigSource.SIMILAR_OF_SIMILAR))) {
                jdbc.update("UPDATE dig_feedback SET source = ?", source.name());
            }
            assertThatCode(() -> jdbc.update("UPDATE dig_feedback SET source = 'GUESS'"))
                    .hasMessageContaining("ck_dig_feedback_source");
            jdbc.update("UPDATE weekly_dig_items SET subgenre_id = 1249, label_kind = 'LABEL', label_name = '레이블'");
            assertThatCode(() -> jdbc.update("UPDATE weekly_dig_items SET label_name = NULL"))
                    .hasMessageContaining("ck_weekly_dig_items_label");

            assertThatCode(() -> jdbc.update("UPDATE dig_feedback SET source = 'SIMILAR_OF_SIMILAR'"))
                    .hasMessageContaining("ck_dig_feedback_source");
            flyway(postgres, "59").migrate();
            for (DigSource source : DigSource.values()) {
                jdbc.update("UPDATE dig_feedback SET source = ?", source.name());
            }
            assertThatCode(() -> jdbc.update("UPDATE dig_feedback SET source = 'GUESS'"))
                    .hasMessageContaining("ck_dig_feedback_source");
        }
    }

    @Test
    void 후보는_대기로_들어가_아티스트당_하나이고_제외할_때만_이유를_남긴다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "56").migrate();
            JdbcTemplate jdbc = jdbc(postgres);

            jdbc.update(INSERT_CANDIDATE, 956101L, "GENRE_FEED");
            jdbc.update(INSERT_CANDIDATE, 956102L, "WIKIDATA");
            Map<String, Object> candidate = jdbc.queryForMap(
                    "SELECT status, reject_reason, miss_count FROM artist_candidates WHERE itunes_artist_id = 956101");
            assertThat(candidate).containsEntry("status", "PENDING").containsEntry("reject_reason", null);
            assertThat(((Number) candidate.get("miss_count")).intValue()).isZero();

            assertThatCode(() -> jdbc.update(INSERT_CANDIDATE, 956101L, "WIKIDATA"))
                    .hasMessageContaining("uk_artist_candidates_itunes");
            assertThatCode(() -> jdbc.update(INSERT_CANDIDATE, 956103L, "KOPIS"))
                    .hasMessageContaining("ck_artist_candidates_origin");
            for (String reason : new String[] {"GENRE", "NAME", "TOO_FEW_SONGS", "NOT_FOUND"}) {
                jdbc.update("UPDATE artist_candidates SET status = 'REJECTED', reject_reason = ? "
                        + "WHERE itunes_artist_id = 956101", reason);
            }
            assertThatCode(() -> jdbc.update("UPDATE artist_candidates SET status = 'REJECTED' "
                    + "WHERE itunes_artist_id = 956102")).hasMessageContaining("ck_artist_candidates_rejected");
            assertThatCode(() -> jdbc.update("UPDATE artist_candidates SET status = 'ACCEPTED' "
                    + "WHERE itunes_artist_id = 956101")).hasMessageContaining("ck_artist_candidates_rejected");

            // 아직 등록하지 않은 아티스트의 하위 장르도 받음
            jdbc.update("INSERT INTO artist_subgenres VALUES (956101, 1231, 'FEED'), (956101, 1249, 'SONG')");
            assertThatCode(() -> jdbc.update("INSERT INTO artist_subgenres VALUES (956101, 1231, 'SONG')"))
                    .hasMessageContaining("pk_artist_subgenres");
            assertThatCode(() -> jdbc.update("INSERT INTO artist_subgenres VALUES (956101, 1242, 'GUESS')"))
                    .hasMessageContaining("ck_artist_subgenres_origin");
        }
    }

    @Test
    void 후보_출처는_V61부터_직접_고른_명단과_이름만_있던_팀도_받고_기존_후보는_그대로_둔다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "60").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update(INSERT_CANDIDATE, 956201L, "GENRE_FEED");
            assertThatCode(() -> jdbc.update(INSERT_CANDIDATE, 956202L, "PICKED"))
                    .hasMessageContaining("ck_artist_candidates_origin");

            flyway(postgres, "61").migrate();

            assertThat(jdbc.queryForObject("SELECT origin FROM artist_candidates", String.class))
                    .isEqualTo("GENRE_FEED");
            for (ArtistCandidateOrigin origin : ArtistCandidateOrigin.values()) {
                jdbc.update("UPDATE artist_candidates SET origin = ?", origin.name());
            }
            assertThatCode(() -> jdbc.update("UPDATE artist_candidates SET origin = 'KOPIS'"))
                    .hasMessageContaining("ck_artist_candidates_origin");
        }
    }

    @Test
    void 작업_기록은_곡_풀_확장과_기존_작업을_모두_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "56").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            String insert = "INSERT INTO job_runs (job, trigger, status, started_at) "
                    + "VALUES (?, 'SCHEDULE', 'SUCCEEDED', LOCALTIMESTAMP)";

            jdbc.update(insert, "CATALOG_EXPAND");
            // 같은 곡 묶기는 V62에서 더한 작업
            for (Job job : EnumSet.complementOf(EnumSet.of(Job.SONG_VERSION_LINK))) {
                jdbc.update(insert, job.name());
            }
            assertThatCode(() -> jdbc.update(insert, "CATALOG_EXPANSION")).hasMessageContaining("ck_job_runs_job");
        }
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

    private Flyway flyway(PostgreSQLContainer<?> postgres, String target) {
        return Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration")
                .target(target)
                .load();
    }
}
