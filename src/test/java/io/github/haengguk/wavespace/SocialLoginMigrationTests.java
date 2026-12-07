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

// V22까지 쌓인 사용자가 V23 뒤에도 비밀번호를 그대로 유지하고, 소셜 연결 제약이 동작하는지 확인
class SocialLoginMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");
    private static final String INSERT_IDENTITY = "INSERT INTO user_identities "
            + "(user_id, provider, provider_user_id, created_at) VALUES (?, ?, ?, CURRENT_TIMESTAMP)";

    @Test
    void V23은_기존_사용자의_비밀번호를_그대로_두고_비밀번호_없는_사용자를_허용한다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "22").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('old-a', 'hash-a'), ('old-b', 'hash-b')");
            assertThatThrownBy(() -> jdbc.update("INSERT INTO users (username, password) VALUES ('no-pw', NULL)"))
                    .isInstanceOf(DataIntegrityViolationException.class);

            flyway(postgres, "23").migrate();

            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE password IS NOT NULL", Integer.class))
                    .isEqualTo(2);
            jdbc.update("INSERT INTO users (username, password) VALUES ('social-a', NULL)");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE password IS NULL", Integer.class))
                    .isEqualTo(1);
        }
    }

    @Test
    void 소셜_계정은_한_사용자에게만_연결되고_사용자는_제공자당_하나만_연결한다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "23").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('id-a', NULL), ('id-b', NULL)");
            long a = idOf(jdbc, "id-a");
            long b = idOf(jdbc, "id-b");

            jdbc.update(INSERT_IDENTITY, a, "GOOGLE", "sub-1");

            // 같은 소셜 계정을 다른 사용자에 연결할 수 없음
            assertThatThrownBy(() -> jdbc.update(INSERT_IDENTITY, b, "GOOGLE", "sub-1"))
                    .isInstanceOf(DataIntegrityViolationException.class);
            // 한 사용자가 같은 제공자의 다른 계정을 또 연결할 수 없음
            assertThatThrownBy(() -> jdbc.update(INSERT_IDENTITY, a, "GOOGLE", "sub-2"))
                    .isInstanceOf(DataIntegrityViolationException.class);
            // 제공자가 다르면 같은 식별자 문자열도 별개
            jdbc.update(INSERT_IDENTITY, a, "NAVER", "sub-1");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM user_identities", Integer.class)).isEqualTo(2);
        }
    }

    @Test
    void V30은_기존_연결을_그대로_두고_카카오만_추가로_허용한다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "29").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('kakao-a', NULL)");
            long a = idOf(jdbc, "kakao-a");
            jdbc.update(INSERT_IDENTITY, a, "NAVER", "n-1");
            assertThatThrownBy(() -> jdbc.update(INSERT_IDENTITY, a, "KAKAO", "k-1"))
                    .isInstanceOf(DataIntegrityViolationException.class);

            flyway(postgres, "30").migrate();

            jdbc.update(INSERT_IDENTITY, a, "KAKAO", "k-1");
            assertThat(jdbc.queryForList("SELECT provider FROM user_identities ORDER BY provider", String.class))
                    .containsExactly("KAKAO", "NAVER");
            assertThatThrownBy(() -> jdbc.update(INSERT_IDENTITY, a, "APPLE", "a-1"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    @Test
    void 알_수_없는_제공자와_없는_사용자는_거절한다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "23").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('id-c', NULL)");
            long c = idOf(jdbc, "id-c");

            assertThatThrownBy(() -> jdbc.update(INSERT_IDENTITY, c, "KAKAO", "sub-1"))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update(INSERT_IDENTITY, 999_999L, "GOOGLE", "sub-3"))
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
