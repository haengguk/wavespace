package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

// V12까지 적용한 빈 DB에 데이터를 넣은 뒤 V13을 적용해, 백필이 기존 데이터를 시간순으로 옮기는지 확인
@Testcontainers
class ActivityBackfillMigrationTests {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));

    @Test
    void 삭제되지_않은_리뷰와_글이_시간순으로_활동이_되고_id_순서가_시간_순서와_같다() {
        Flyway before = flyway("12");
        before.migrate();
        JdbcTemplate jdbc = new JdbcTemplate(new DriverManagerDataSource(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword()));
        jdbc.update("INSERT INTO users (username, password) VALUES ('u1', 'x'), ('u2', 'x')");
        long first = jdbc.queryForObject("SELECT id FROM users WHERE username = 'u1'", Long.class);
        long second = jdbc.queryForObject("SELECT id FROM users WHERE username = 'u2'", Long.class);

        // 리뷰 전체 뒤에 글 전체를 넣으면 순서가 어긋나도록 두 종류의 시각을 섞음. 삽입 순서도 시각과 다름
        insertPost(jdbc, second, "FREE", "2025-01-01 10:00:00", false);
        insertReview(jdbc, first, 4, "2025-01-01 09:00:00", false);
        insertPost(jdbc, first, "RECOMMEND", "2025-01-01 11:00:00", false);
        insertReview(jdbc, second, 5, "2025-01-01 12:00:00", false);
        insertReview(jdbc, second, 3, "2025-01-01 08:00:00", true);
        insertPost(jdbc, first, "FREE", "2025-01-01 07:00:00", true);
        insertPost(jdbc, second, "RECOMMEND", "2025-01-01 10:30:00", false);

        flyway("13").migrate();

        List<Map<String, Object>> activities = jdbc.queryForList(
                "SELECT id, type, created_at FROM activities ORDER BY id");
        assertThat(activities).hasSize(5);
        assertThat(activities).extracting(row -> row.get("type"))
                .containsExactly("REVIEW", "POST", "POST", "POST", "REVIEW");
        List<String> times = jdbc.queryForList(
                "SELECT to_char(created_at, 'HH24:MI') FROM activities ORDER BY id", String.class);
        assertThat(times).containsExactly("09:00", "10:00", "10:30", "11:00", "12:00");

        int liveReviews = jdbc.queryForObject("SELECT COUNT(*) FROM reviews WHERE deleted_at IS NULL", Integer.class);
        int livePosts = jdbc.queryForObject("SELECT COUNT(*) FROM posts WHERE deleted_at IS NULL", Integer.class);
        assertThat(activities).hasSize(liveReviews + livePosts);
        // 삭제된 리뷰·글은 활동으로 옮기지 않음
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM activities a
                LEFT JOIN reviews r ON r.id = a.review_id LEFT JOIN posts p ON p.id = a.post_id
                WHERE r.deleted_at IS NOT NULL OR p.deleted_at IS NOT NULL
                """, Integer.class)).isZero();
    }

    private Flyway flyway(String target) {
        return Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration")
                .target(target)
                .load();
    }

    private void insertReview(JdbcTemplate jdbc, long userId, int rating, String createdAt, boolean deleted) {
        jdbc.update("""
                INSERT INTO reviews (user_id, rating, created_at, like_count, deleted_at)
                VALUES (?, ?, CAST(? AS timestamp), 0, CASE WHEN ? THEN CAST(? AS timestamp) END)
                """, userId, rating, createdAt, deleted, createdAt);
    }

    private void insertPost(JdbcTemplate jdbc, long userId, String category, String createdAt, boolean deleted) {
        jdbc.update("""
                INSERT INTO posts (user_id, title, category, created_at, like_count, comment_count, deleted_at)
                VALUES (?, 't', ?, CAST(? AS timestamp), 0, 0, CASE WHEN ? THEN CAST(? AS timestamp) END)
                """, userId, category, createdAt, deleted, createdAt);
    }
}
