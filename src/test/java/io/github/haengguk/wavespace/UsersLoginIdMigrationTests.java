package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.sql.Timestamp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// V38 login_id가 비밀번호 계정에만 복사되고, 로그인 아이디·사용자 이름의 대소문자 중복을 막는지 확인
class UsersLoginIdMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");
    private static final String INSERT_USER = "INSERT INTO %s.users (username, password, deleted_at, created_at, "
            + "signup_method) VALUES (?, ?, ?, LOCALTIMESTAMP, ?)";

    @Test
    void 비밀번호_계정만_로그인_아이디를_받고_대소문자만_다른_값은_막는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            JdbcTemplate jdbc = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(),
                    postgres.getUsername(), postgres.getPassword()));

            migrate(postgres, "public", "37");
            jdbc.update(INSERT_USER.formatted("public"), "Legacy_Fan", "hash", null, "PASSWORD");
            jdbc.update(INSERT_USER.formatted("public"), "social_fan", null, null, "GOOGLE");
            jdbc.update(INSERT_USER.formatted("public"), "deleted-3", "unusable", Timestamp.valueOf(
                    "2026-01-01 00:00:00"), "PASSWORD");
            migrate(postgres, "public", "38");

            assertThat(loginIdOf(jdbc, "Legacy_Fan")).isEqualTo("Legacy_Fan");
            assertThat(loginIdOf(jdbc, "social_fan")).isNull();
            assertThat(loginIdOf(jdbc, "deleted-3")).isNull();
            assertThat(jdbc.queryForObject("SELECT username_changed_at FROM users WHERE username = 'Legacy_Fan'",
                    Timestamp.class)).isNull();

            assertThatThrownBy(() -> jdbc.update(INSERT_USER.formatted("public"), "LEGACY_FAN", "hash", null,
                    "PASSWORD")).isInstanceOf(DataIntegrityViolationException.class);
            jdbc.update("UPDATE users SET login_id = 'fan_login' WHERE username = 'social_fan'");
            assertThatThrownBy(() -> jdbc.update("UPDATE users SET login_id = 'LEGACY_fan' WHERE username = 'deleted-3'"))
                    .isInstanceOf(DataIntegrityViolationException.class);
            // 로그인 아이디가 없는 계정은 여러 개 공존
            jdbc.update(INSERT_USER.formatted("public"), "another_social", null, null, "KAKAO");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE login_id IS NULL", Integer.class))
                    .isEqualTo(2);

            // 대소문자만 다른 이름이 이미 있으면 마이그레이션 실패
            migrate(postgres, "dup", "37");
            jdbc.update(INSERT_USER.formatted("dup"), "SameName", "hash", null, "PASSWORD");
            jdbc.update(INSERT_USER.formatted("dup"), "samename", "hash", null, "PASSWORD");
            assertThatThrownBy(() -> migrate(postgres, "dup", "38")).isInstanceOf(FlywayException.class);
        }
    }

    private static void migrate(PostgreSQLContainer<?> postgres, String schema, String target) {
        Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .schemas(schema)
                .locations("classpath:db/migration")
                .target(target)
                .load()
                .migrate();
    }

    private static String loginIdOf(JdbcTemplate jdbc, String username) {
        return jdbc.queryForObject("SELECT login_id FROM users WHERE username = ?", String.class, username);
    }
}
