package io.github.haengguk.wavespace;

import io.github.haengguk.wavespace.models.AdminAuditAction;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.sql.Timestamp;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// V33까지 쌓인 회원이 V34 뒤에 가장 이른 흔적의 가입 시각과 추정 가입 경로를 갖는지, 새 테이블 제약이 동작하는지 확인
class AdminStatsMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");

    @Test
    void V34는_가입_시각을_가장_이른_흔적으로_가입_경로를_첫_연결_제공자로_채운다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "33").migrate();
            JdbcTemplate jdbc = jdbc(postgres);

            jdbc.update("INSERT INTO users (username, password, terms_agreed_at) VALUES ('pw-old', 'hash', ?)",
                    ts(2026, 1, 10));
            jdbc.update("INSERT INTO users (username, password, onboarded_at) VALUES ('social-only', NULL, ?)",
                    ts(2026, 2, 2));
            jdbc.update("INSERT INTO users (username, password) VALUES ('social-pw', 'hash'), "
                    + "('post-only', 'hash'), ('no-trace', 'hash'), ('orphan-social', NULL)");
            long pwOld = idOf(jdbc, "pw-old");
            long socialOnly = idOf(jdbc, "social-only");
            long socialPw = idOf(jdbc, "social-pw");
            long postOnly = idOf(jdbc, "post-only");

            jdbc.update("INSERT INTO songs (title, release_year, like_count, average_rating, review_count) "
                    + "VALUES ('곡', 2020, 0, 0, 0)");
            long songId = jdbc.queryForObject("SELECT id FROM songs LIMIT 1", Long.class);
            jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) "
                    + "VALUES (?, ?, 8, ?, 0)", pwOld, songId, ts(2025, 12, 1));
            jdbc.update("INSERT INTO posts (user_id, title, content, created_at, like_count, comment_count) "
                    + "VALUES (?, '글', '본문', ?, 0, 0)", postOnly, ts(2025, 6, 1));
            // 나중에 연결한 제공자가 id는 앞서도 연결 시각이 이른 쪽이 가입 경로
            jdbc.update("INSERT INTO user_identities (user_id, provider, provider_user_id, created_at) "
                    + "VALUES (?, 'NAVER', 'n-1', ?)", socialOnly, ts(2026, 3, 1));
            jdbc.update("INSERT INTO user_identities (user_id, provider, provider_user_id, created_at) "
                    + "VALUES (?, 'GOOGLE', 'g-1', ?)", socialOnly, ts(2026, 2, 1));
            jdbc.update("INSERT INTO user_identities (user_id, provider, provider_user_id, created_at) "
                    + "VALUES (?, 'KAKAO', 'k-1', ?)", socialPw, ts(2026, 4, 1));

            flyway(postgres, "34").migrate();

            assertThat(createdAt(jdbc, "pw-old")).isEqualTo(ts(2025, 12, 1));
            assertThat(createdAt(jdbc, "social-only")).isEqualTo(ts(2026, 2, 1));
            assertThat(createdAt(jdbc, "social-pw")).isEqualTo(ts(2026, 4, 1));
            assertThat(createdAt(jdbc, "post-only")).isEqualTo(ts(2025, 6, 1));
            assertThat(jdbc.queryForObject("SELECT created_at >= LOCALTIMESTAMP - INTERVAL '1 hour' "
                    + "FROM users WHERE username = 'no-trace'", Boolean.class)).isTrue();

            assertThat(signupMethod(jdbc, "pw-old")).isEqualTo("PASSWORD");
            assertThat(signupMethod(jdbc, "social-only")).isEqualTo("GOOGLE");
            // 비밀번호가 있으면 소셜 연결이 있어도 비밀번호 가입으로 추정(알려진 한계)
            assertThat(signupMethod(jdbc, "social-pw")).isEqualTo("PASSWORD");
            assertThat(signupMethod(jdbc, "orphan-social")).isEqualTo("PASSWORD");
        }
    }

    @Test
    void 방문은_하루_한_줄이고_가입_경로와_관리_기록의_값은_정해진_것만_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "34").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password, created_at, signup_method) "
                    + "VALUES ('visitor', 'hash', LOCALTIMESTAMP, 'PASSWORD')");
            long visitor = idOf(jdbc, "visitor");

            String insertVisit = "INSERT INTO user_daily_visits (visit_date, user_id) VALUES (DATE '2026-12-03', ?) "
                    + "ON CONFLICT (visit_date, user_id) DO NOTHING";
            assertThat(jdbc.update(insertVisit, visitor)).isEqualTo(1);
            assertThat(jdbc.update(insertVisit, visitor)).isZero();
            assertThatThrownBy(() -> jdbc.update(
                    "INSERT INTO user_daily_visits (visit_date, user_id) VALUES (DATE '2026-12-03', 999999)"))
                    .isInstanceOf(DataIntegrityViolationException.class);

            assertThatThrownBy(() -> jdbc.update("UPDATE users SET signup_method = 'EMAIL' WHERE id = ?", visitor))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update("INSERT INTO users (username, password) VALUES ('no-method', 'x')"))
                    .isInstanceOf(DataIntegrityViolationException.class);

            String insertLog = "INSERT INTO admin_audit_logs (admin_id, action, target_type, target_id, details, "
                    + "created_at) VALUES (?, ?, ?, 1, CAST(? AS jsonb), LOCALTIMESTAMP)";
            jdbc.update(insertLog, visitor, "USER_SUSPEND", "USER", "{\"days\":7}");
            assertThat(jdbc.queryForObject(
                    "SELECT details ->> 'days' FROM admin_audit_logs WHERE action = 'USER_SUSPEND'", String.class))
                    .isEqualTo("7");
            assertThatThrownBy(() -> jdbc.update(insertLog, visitor, "USER_DELETE", "USER", "{}"))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update(insertLog, visitor, "REPORT_HIDE", "SONG", "{}"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    @Test
    void V63부터_신고_없이_숨긴_기록을_받고_기존_기록과_정해진_값은_그대로다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "62").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password, created_at, signup_method) "
                    + "VALUES ('admin', 'hash', LOCALTIMESTAMP, 'PASSWORD')");
            long admin = idOf(jdbc, "admin");
            String insertLog = "INSERT INTO admin_audit_logs (admin_id, action, target_type, target_id, created_at) "
                    + "VALUES (?, ?, 'POST', 1, LOCALTIMESTAMP)";
            jdbc.update(insertLog, admin, "REPORT_HIDE");
            assertThatThrownBy(() -> jdbc.update(insertLog, admin, "CONTENT_HIDE"))
                    .isInstanceOf(DataIntegrityViolationException.class);

            flyway(postgres, "63").migrate();

            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs", Integer.class)).isEqualTo(1);
            for (AdminAuditAction action : AdminAuditAction.values()) {
                jdbc.update(insertLog, admin, action.name());
            }
            assertThatThrownBy(() -> jdbc.update(insertLog, admin, "CONTENT_DELETE"))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    private static Timestamp ts(int year, int month, int day) {
        return Timestamp.valueOf(LocalDateTime.of(year, month, day, 9, 30));
    }

    private Timestamp createdAt(JdbcTemplate jdbc, String username) {
        return jdbc.queryForObject("SELECT created_at FROM users WHERE username = ?", Timestamp.class, username);
    }

    private String signupMethod(JdbcTemplate jdbc, String username) {
        return jdbc.queryForObject("SELECT signup_method FROM users WHERE username = ?", String.class, username);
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
