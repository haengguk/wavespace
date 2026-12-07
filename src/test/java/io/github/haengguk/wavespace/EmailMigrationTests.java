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

// V21까지 쌓인 사용자가 V22 뒤에도 그대로 남고, 인증된 이메일만 유일하다는 제약이 동작하는지 확인
class EmailMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");

    @Test
    void V22는_기존_사용자를_그대로_두고_이메일_열은_비운다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "21").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('old-a', 'x'), ('old-b', 'x')");

            flyway(postgres, "22").migrate();

            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users", Integer.class)).isEqualTo(2);
            assertThat(jdbc.queryForObject("""
                    SELECT COUNT(*) FROM users
                    WHERE email IS NOT NULL OR email_verified_at IS NOT NULL OR terms_agreed_at IS NOT NULL
                    """, Integer.class)).isZero();
        }
    }

    @Test
    void 인증된_이메일만_대소문자를_무시하고_유일하다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "22").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('em-a', 'x'), ('em-b', 'x'), ('em-c', 'x')");
            long a = idOf(jdbc, "em-a");
            long b = idOf(jdbc, "em-b");
            long c = idOf(jdbc, "em-c");

            // 미인증 주소는 몇 개든 겹칠 수 있음
            jdbc.update("UPDATE users SET email = 'same@mail.test' WHERE id IN (?, ?)", a, b);

            // 인증된 쪽이 하나 생기면 같은 주소를 가진 미인증 행은 그대로 두고 인증 행만 막음
            jdbc.update("UPDATE users SET email_verified_at = CURRENT_TIMESTAMP WHERE id = ?", a);
            assertThatThrownBy(() -> jdbc.update(
                    "UPDATE users SET email_verified_at = CURRENT_TIMESTAMP WHERE id = ?", b))
                    .isInstanceOf(DataIntegrityViolationException.class);

            // 대소문자만 다른 주소로도 인증 행을 만들 수 없음
            jdbc.update("UPDATE users SET email = 'SAME@Mail.test' WHERE id = ?", c);
            assertThatThrownBy(() -> jdbc.update(
                    "UPDATE users SET email_verified_at = CURRENT_TIMESTAMP WHERE id = ?", c))
                    .isInstanceOf(DataIntegrityViolationException.class);

            // 인증 행이 비워지면(탈퇴 등) 같은 주소를 다시 인증할 수 있음
            jdbc.update("UPDATE users SET email = NULL, email_verified_at = NULL WHERE id = ?", a);
            jdbc.update("UPDATE users SET email_verified_at = CURRENT_TIMESTAMP WHERE id = ?", b);
            assertThat(jdbc.queryForObject(
                    "SELECT COUNT(*) FROM users WHERE email_verified_at IS NOT NULL", Integer.class)).isEqualTo(1);
        }
    }

    @Test
    void 인증_시각이_있으면_이메일도_있어야_한다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "22").migrate();
            JdbcTemplate jdbc = jdbc(postgres);

            assertThatThrownBy(() -> jdbc.update(
                    "INSERT INTO users (username, password, email_verified_at) "
                            + "VALUES ('em-null', 'x', CURRENT_TIMESTAMP)"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    @Test
    void 이메일_토큰은_목적과_해시_유일성을_지킨다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "22").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('tk-a', 'x')");
            long userId = idOf(jdbc, "tk-a");
            String hash = "a".repeat(64);
            String insert = "INSERT INTO email_tokens (user_id, purpose, token_hash, email, expires_at, created_at) "
                    + "VALUES (?, ?, ?, 'tk@mail.test', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)";

            jdbc.update(insert, userId, "VERIFY_EMAIL", hash);

            assertThatThrownBy(() -> jdbc.update(insert, userId, "RESET_PASSWORD", hash))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update(insert, userId, "OTHER", "b".repeat(64)))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update(insert, 999_999L, "VERIFY_EMAIL", "c".repeat(64)))
                    .isInstanceOf(DataIntegrityViolationException.class);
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
