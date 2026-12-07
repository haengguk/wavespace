package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// V18까지 적용한 DB의 기존 리뷰가 V19 뒤에도 그대로 남고, 확장된 열과 제약이 동작하는지 확인
@Testcontainers
class ReviewCommentMigrationTests {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));

    @Test
    void V19는_기존_리뷰를_보존하고_본문_3000자와_댓글_테이블을_허용한다() {
        flyway("18").migrate();
        JdbcTemplate jdbc = jdbc();
        jdbc.update("INSERT INTO users (username, password) VALUES ('rc-author', 'x'), ('rc-fan', 'x')");
        long authorId = idOf(jdbc, "rc-author");
        long fanId = idOf(jdbc, "rc-fan");
        jdbc.update("INSERT INTO songs (title, release_year, like_count, average_rating, review_count) "
                + "VALUES ('곡', 2020, 0, 0, 0)");
        long songId = jdbc.queryForObject("SELECT id FROM songs LIMIT 1", Long.class);
        String oldComment = "가".repeat(255);
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, comment, created_at, like_count) "
                + "VALUES (?, ?, 8, ?, CURRENT_TIMESTAMP, 2)", authorId, songId, oldComment);
        long reviewId = jdbc.queryForObject("SELECT id FROM reviews LIMIT 1", Long.class);

        // V18에서는 256자 이상의 본문이 열 길이에 막힘
        assertThatThrownBy(() -> jdbc.update("UPDATE reviews SET comment = ? WHERE id = ?", "가".repeat(256), reviewId))
                .isInstanceOf(DataIntegrityViolationException.class);

        flyway("19").migrate();

        // 기존 값은 그대로이고 새 열은 기본값
        assertThat(jdbc.queryForObject("SELECT comment FROM reviews WHERE id = ?", String.class, reviewId))
                .isEqualTo(oldComment);
        assertThat(jdbc.queryForObject("SELECT like_count FROM reviews WHERE id = ?", Integer.class, reviewId))
                .isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT comment_count FROM reviews WHERE id = ?", Integer.class, reviewId))
                .isZero();
        assertThat(jdbc.queryForObject("SELECT updated_at FROM reviews WHERE id = ?", Object.class, reviewId))
                .isNull();

        jdbc.update("UPDATE reviews SET comment = ? WHERE id = ?", "나".repeat(3000), reviewId);
        assertThat(jdbc.queryForObject("SELECT length(comment) FROM reviews WHERE id = ?", Integer.class, reviewId))
                .isEqualTo(3000);
        assertThatThrownBy(() -> jdbc.update("UPDATE reviews SET comment = ? WHERE id = ?", "나".repeat(3001), reviewId))
                .isInstanceOf(DataIntegrityViolationException.class);

        // 댓글은 500자까지, 리뷰와 사용자가 있어야 함
        jdbc.update("INSERT INTO review_comments (review_id, user_id, comment, created_at) "
                + "VALUES (?, ?, ?, CURRENT_TIMESTAMP)", reviewId, fanId, "다".repeat(500));
        assertThatThrownBy(() -> jdbc.update("INSERT INTO review_comments (review_id, user_id, comment, created_at) "
                + "VALUES (?, ?, ?, CURRENT_TIMESTAMP)", reviewId, fanId, "다".repeat(501)))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO review_comments (review_id, user_id, comment, created_at) "
                + "VALUES (-1, ?, '댓글', CURRENT_TIMESTAMP)", fanId))
                .isInstanceOf(DataIntegrityViolationException.class);
        long commentId = jdbc.queryForObject("SELECT id FROM review_comments LIMIT 1", Long.class);

        // 알림은 REVIEW_COMMENT 유형을 대상과 댓글이 모두 있을 때만 허용하고 기존 유형 규칙은 유지
        String notification = "INSERT INTO notifications (recipient_id, actor_id, type, target_id, comment_id, created_at) "
                + "VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)";
        jdbc.update(notification, authorId, fanId, "REVIEW_COMMENT", reviewId, commentId);
        assertThatThrownBy(() -> jdbc.update(notification, authorId, fanId, "REVIEW_COMMENT", reviewId, null))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(notification, authorId, fanId, "REVIEW_LIKE", reviewId, commentId))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(notification, authorId, fanId, "REVIEW_REPLY", reviewId, commentId))
                .isInstanceOf(DataIntegrityViolationException.class);

        // 신고 대상에 REVIEW_COMMENT 추가, 그 밖의 값은 계속 거절
        String report = "INSERT INTO reports (reporter_id, target_type, target_id, reason, created_at) "
                + "VALUES (?, ?, ?, 'SPAM', CURRENT_TIMESTAMP)";
        jdbc.update(report, fanId, "REVIEW_COMMENT", commentId);
        assertThatThrownBy(() -> jdbc.update(report, fanId, "SONG", commentId))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private long idOf(JdbcTemplate jdbc, String username) {
        return jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
    }

    private JdbcTemplate jdbc() {
        return new JdbcTemplate(new DriverManagerDataSource(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword()));
    }

    private Flyway flyway(String target) {
        return Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration")
                .target(target)
                .load();
    }
}
