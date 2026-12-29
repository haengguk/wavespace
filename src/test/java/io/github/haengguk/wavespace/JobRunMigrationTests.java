package io.github.haengguk.wavespace;

import io.github.haengguk.wavespace.models.Job;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// V35 job_runs가 정해진 작업·계기·상태만 받고 결과 JSON을 담는지 확인
class JobRunMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");
    private static final String INSERT = "INSERT INTO job_runs (job, trigger, status, started_at, result) "
            + "VALUES (?, ?, ?, LOCALTIMESTAMP, CAST(? AS JSONB))";

    @Test
    void 작업_실행_기록은_정해진_작업과_계기와_상태만_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            Flyway.configure()
                    .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                    .locations("classpath:db/migration")
                    .target("35")
                    .load()
                    .migrate();
            JdbcTemplate jdbc = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(),
                    postgres.getUsername(), postgres.getPassword()));

            // 신보 수집은 해당 단위가 들어오기 전에도 받음
            jdbc.update(INSERT, "RELEASE_SYNC", "SCHEDULE", "RUNNING", null);
            jdbc.update(INSERT, "CONCERT_SYNC", "MANUAL", "PARTIAL", "{\"created\":3}");
            assertThat(jdbc.queryForObject("SELECT result ->> 'created' FROM job_runs WHERE job = 'CONCERT_SYNC'",
                    String.class)).isEqualTo("3");

            assertThatThrownBy(() -> jdbc.update(INSERT, "UNKNOWN_JOB", "SCHEDULE", "SUCCEEDED", null))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update(INSERT, "CHART_SYNC", "API", "SUCCEEDED", null))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update(INSERT, "CHART_SYNC", "SCHEDULE", "DONE", null))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update("INSERT INTO job_runs (job, trigger, triggered_by, status, started_at) "
                    + "VALUES ('CHART_SYNC', 'MANUAL', 999999, 'RUNNING', LOCALTIMESTAMP)"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    @Test
    void V46부터_디깅_후보_수집_작업_기록을_받고_기존_작업도_그대로_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "45").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            assertThatThrownBy(() -> jdbc.update(INSERT, "DIG_POOL_SYNC", "SCHEDULE", "RUNNING", null))
                    .isInstanceOf(DataIntegrityViolationException.class);

            flyway(postgres, "46").migrate();

            jdbc.update(INSERT, "DIG_POOL_SYNC", "MANUAL", "SUCCEEDED", "{\"collected\":12}");
            for (String job : new String[] {"CHART_SYNC", "CATALOG_REVALIDATE", "ARTIST_IMAGE_SYNC", "CONCERT_SYNC",
                    "RELEASE_SYNC", "REFRESH_TOKEN_CLEANUP", "EMAIL_TOKEN_CLEANUP", "STATS_RETENTION",
                    "AVATAR_ORPHAN_CLEANUP"}) {
                jdbc.update(INSERT, job, "SCHEDULE", "SUCCEEDED", null);
            }
            assertThat(jdbc.queryForObject("SELECT result ->> 'collected' FROM job_runs WHERE job = 'DIG_POOL_SYNC'",
                    String.class)).isEqualTo("12");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM job_runs", Integer.class)).isEqualTo(10);
            assertThatThrownBy(() -> jdbc.update(INSERT, "DIG_SYNC", "SCHEDULE", "SUCCEEDED", null))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    @Test
    void V48부터_주간_디깅_작업_기록을_받고_기존_작업도_그대로_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "47").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            assertThatThrownBy(() -> jdbc.update(INSERT, "WEEKLY_DIG", "SCHEDULE", "RUNNING", null))
                    .isInstanceOf(DataIntegrityViolationException.class);

            flyway(postgres, "48").migrate();

            jdbc.update(INSERT, "WEEKLY_DIG", "MANUAL", "PARTIAL",
                    "{\"users\":3,\"created\":2,\"skipped\":0,\"failed\":1,\"purged\":0}");
            for (String job : new String[] {"CHART_SYNC", "CATALOG_REVALIDATE", "ARTIST_IMAGE_SYNC", "CONCERT_SYNC",
                    "RELEASE_SYNC", "DIG_POOL_SYNC", "REFRESH_TOKEN_CLEANUP", "EMAIL_TOKEN_CLEANUP",
                    "STATS_RETENTION", "AVATAR_ORPHAN_CLEANUP"}) {
                jdbc.update(INSERT, job, "SCHEDULE", "SUCCEEDED", null);
            }
            assertThat(jdbc.queryForObject("SELECT result ->> 'failed' FROM job_runs WHERE job = 'WEEKLY_DIG'",
                    String.class)).isEqualTo("1");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM job_runs", Integer.class)).isEqualTo(11);
        }
    }

    @Test
    void V49부터_취향_이웃_계산_작업_기록을_받고_기존_작업도_그대로_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "48").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            assertThatThrownBy(() -> jdbc.update(INSERT, "TASTE_NEIGHBOR_SYNC", "SCHEDULE", "RUNNING", null))
                    .isInstanceOf(DataIntegrityViolationException.class);

            flyway(postgres, "49").migrate();

            jdbc.update(INSERT, "TASTE_NEIGHBOR_SYNC", "MANUAL", "SUCCEEDED", "{\"users\":12,\"pairs\":30}");
            for (String job : new String[] {"CHART_SYNC", "CATALOG_REVALIDATE", "ARTIST_IMAGE_SYNC", "CONCERT_SYNC",
                    "RELEASE_SYNC", "DIG_POOL_SYNC", "WEEKLY_DIG", "REFRESH_TOKEN_CLEANUP", "EMAIL_TOKEN_CLEANUP",
                    "STATS_RETENTION", "AVATAR_ORPHAN_CLEANUP"}) {
                jdbc.update(INSERT, job, "SCHEDULE", "SUCCEEDED", null);
            }
            assertThat(jdbc.queryForObject(
                    "SELECT result ->> 'pairs' FROM job_runs WHERE job = 'TASTE_NEIGHBOR_SYNC'", String.class))
                    .isEqualTo("30");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM job_runs", Integer.class)).isEqualTo(12);
            assertThatThrownBy(() -> jdbc.update(INSERT, "TASTE_SYNC", "SCHEDULE", "SUCCEEDED", null))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    @Test
    void V64부터_한_작업은_실행_중_기록과_같은_예약의_기록을_하나만_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "63").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update(INSERT, "CHART_SYNC", "SCHEDULE", "RUNNING", null);
            jdbc.update(INSERT, "CHART_SYNC", "MANUAL", "RUNNING", null);
            jdbc.update(INSERT, "RELEASE_SYNC", "SCHEDULE", "RUNNING", null);

            flyway(postgres, "64").migrate();

            // 겹친 실행 중 기록은 마지막 하나만 남고 나머지는 중단으로 닫힘
            assertThat(jdbc.queryForList("SELECT status FROM job_runs ORDER BY id", String.class))
                    .containsExactly("FAILED", "RUNNING", "RUNNING");
            assertThat(jdbc.queryForObject("SELECT finished_at IS NOT NULL AND summary = '서버 재시작으로 중단' "
                    + "FROM job_runs ORDER BY id LIMIT 1", Boolean.class)).isTrue();
            assertThatThrownBy(() -> jdbc.update(INSERT, "CHART_SYNC", "SCHEDULE", "RUNNING", null))
                    .isInstanceOf(DataIntegrityViolationException.class);
            // 새 열을 모르는 이전 버전의 기록은 끝난 뒤 몇 번이든 받음
            jdbc.update(INSERT, "WEEKLY_DIG", "SCHEDULE", "SUCCEEDED", null);
            jdbc.update(INSERT, "WEEKLY_DIG", "SCHEDULE", "SUCCEEDED", null);

            String scheduled = "INSERT INTO job_runs (job, trigger, status, started_at, scheduled_for) "
                    + "VALUES (?, 'SCHEDULE', 'SUCCEEDED', LOCALTIMESTAMP, TIMESTAMP '2026-12-28 06:00:00')";
            jdbc.update(scheduled, "WEEKLY_DIG");
            jdbc.update(scheduled, "CATALOG_EXPAND");
            assertThatThrownBy(() -> jdbc.update(scheduled, "WEEKLY_DIG"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    @Test
    void V62부터_같은_곡_묶기_작업_기록을_받고_기존_작업도_그대로_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "61").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO songs (itunes_track_id, title, release_year, like_count, average_rating, "
                    + "review_count) VALUES (1, '기존 곡', 2026, 0, 4.0, 1)");
            assertThatThrownBy(() -> jdbc.update(INSERT, "SONG_VERSION_LINK", "SCHEDULE", "RUNNING", null))
                    .isInstanceOf(DataIntegrityViolationException.class);

            flyway(postgres, "62").migrate();

            for (Job job : Job.values()) {
                jdbc.update(INSERT, job.name(), "SCHEDULE", "SUCCEEDED", null);
            }
            assertThatThrownBy(() -> jdbc.update(INSERT, "SONG_VERSIONS", "SCHEDULE", "SUCCEEDED", null))
                    .isInstanceOf(DataIntegrityViolationException.class);
            // 기존 곡은 혼자인 채로 남고, 묶음 번호는 있는 곡만 가리킴
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM songs WHERE version_group_id IS NULL",
                    Integer.class)).isEqualTo(1);
            assertThatThrownBy(() -> jdbc.update("UPDATE songs SET version_group_id = 999999"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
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
