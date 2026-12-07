package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// V23까지 쌓인 사용자·신고가 V24 뒤에 일반 사용자·미처리 상태로 남고, 역할·조치 제약이 동작하는지 확인
class AdminReportMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");

    @Test
    void V24는_기존_사용자를_정지_없는_일반_사용자로_두고_기존_신고를_미처리로_남긴다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "23").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('old-a', 'hash-a'), ('old-b', 'hash-b')");
            long a = idOf(jdbc, "old-a");
            jdbc.update("INSERT INTO reports (reporter_id, target_type, target_id, reason, created_at) "
                    + "VALUES (?, 'REVIEW', 1, 'SPAM', CURRENT_TIMESTAMP)", a);

            flyway(postgres, "24").migrate();

            assertThat(jdbc.queryForObject(
                    "SELECT COUNT(*) FROM users WHERE role = 'USER' AND suspended_until IS NULL", Integer.class))
                    .isEqualTo(2);
            assertThat(jdbc.queryForObject("""
                    SELECT COUNT(*) FROM reports
                    WHERE status = 'RECEIVED' AND handled_by IS NULL AND handled_at IS NULL AND action IS NULL
                    """, Integer.class)).isEqualTo(1);
        }
    }

    @Test
    void 알_수_없는_역할과_조치와_없는_처리자는_거절한다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "24").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('admin-a', 'hash')");
            long a = idOf(jdbc, "admin-a");
            jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", a);
            jdbc.update("INSERT INTO reports (reporter_id, target_type, target_id, reason, created_at) "
                    + "VALUES (?, 'POST', 1, 'SPAM', CURRENT_TIMESTAMP)", a);

            assertThatThrownBy(() -> jdbc.update("UPDATE users SET role = 'OWNER' WHERE id = ?", a))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update("UPDATE reports SET action = 'DELETE'"))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update("UPDATE reports SET handled_by = 999999"))
                    .isInstanceOf(DataIntegrityViolationException.class);

            jdbc.update("UPDATE reports SET status = 'RESOLVED', action = 'HIDE', handled_by = ?, "
                    + "handled_at = CURRENT_TIMESTAMP", a);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM reports WHERE action = 'HIDE'", Integer.class))
                    .isEqualTo(1);
        }
    }

    private long idOf(JdbcTemplate jdbc, String username) {
        return jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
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
