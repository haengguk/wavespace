package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.sql.Timestamp;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;

// V33까지 적용한 DB의 좋아요가 V36 뒤 알림 시각으로 복원되는지 확인. 다른 트랙의 V34·V35는 있으면 함께 적용
@Testcontainers
class ReviewLikeTimeMigrationTests {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));

    private static final LocalDateTime FAN_LIKED_AT = LocalDateTime.of(2026, 11, 28, 21, 15, 30);
    private static final LocalDateTime OTHER_LIKED_AT = LocalDateTime.of(2026, 12, 1, 9, 0);

    @Test
    void V36은_살아_있는_좋아요만_알림_시각으로_복원하고_나머지는_비워_둔다() {
        flyway("33").migrate();
        JdbcTemplate jdbc = jdbc();
        jdbc.update("INSERT INTO users (username, password) VALUES "
                + "('rl-author', 'x'), ('rl-fan', 'x'), ('rl-other', 'x'), ('rl-gone', 'x'), ('rl-post', 'x')");
        long authorId = idOf(jdbc, "rl-author");
        long fanId = idOf(jdbc, "rl-fan");
        long otherId = idOf(jdbc, "rl-other");
        long goneId = idOf(jdbc, "rl-gone");
        long postFanId = idOf(jdbc, "rl-post");
        jdbc.update("INSERT INTO songs (title, release_year, like_count, average_rating, review_count) "
                + "VALUES ('곡', 2020, 0, 0, 0)");
        long songId = jdbc.queryForObject("SELECT id FROM songs LIMIT 1", Long.class);
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, comment, created_at, like_count) "
                + "VALUES (?, ?, 8, '첫 리뷰', CURRENT_TIMESTAMP, 4)", authorId, songId);
        long reviewId = jdbc.queryForObject("SELECT id FROM reviews LIMIT 1", Long.class);

        // 남의 리뷰 좋아요 2건(알림 있음), 자기 리뷰 좋아요(알림 없음), 다른 종류 알림만 있는 좋아요
        String like = "INSERT INTO review_likes (user_id, review_id) VALUES (?, ?)";
        jdbc.update(like, fanId, reviewId);
        jdbc.update(like, otherId, reviewId);
        jdbc.update(like, authorId, reviewId);
        jdbc.update(like, postFanId, reviewId);

        String notification = "INSERT INTO notifications (recipient_id, actor_id, type, target_id, created_at, read_at) "
                + "VALUES (?, ?, ?, ?, ?, ?)";
        jdbc.update(notification, authorId, fanId, "REVIEW_LIKE", reviewId, Timestamp.valueOf(FAN_LIKED_AT), null);
        jdbc.update(notification, authorId, otherId, "REVIEW_LIKE", reviewId, Timestamp.valueOf(OTHER_LIKED_AT),
                Timestamp.valueOf(OTHER_LIKED_AT.plusHours(1)));
        // 취소 뒤 남은 읽은 알림: 좋아요 행이 없으므로 새 행이 생기면 안 됨
        jdbc.update(notification, authorId, goneId, "REVIEW_LIKE", reviewId, Timestamp.valueOf(OTHER_LIKED_AT),
                Timestamp.valueOf(OTHER_LIKED_AT));
        // 같은 번호를 가리키는 게시글 좋아요 알림은 리뷰 좋아요 시각이 아님
        jdbc.update(notification, authorId, postFanId, "POST_LIKE", reviewId, Timestamp.valueOf(FAN_LIKED_AT), null);

        flyway("36").migrate();

        assertThat(likedAt(jdbc, fanId, reviewId)).isEqualTo(FAN_LIKED_AT);
        assertThat(likedAt(jdbc, otherId, reviewId)).isEqualTo(OTHER_LIKED_AT);
        assertThat(likedAt(jdbc, authorId, reviewId)).isNull();
        assertThat(likedAt(jdbc, postFanId, reviewId)).isNull();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM review_likes", Integer.class)).isEqualTo(4);
        assertThat(jdbc.queryForObject("SELECT like_count FROM reviews WHERE id = ?", Integer.class, reviewId))
                .isEqualTo(4);

        // 새 좋아요는 시각과 함께, 시각 없는 행도 계속 허용
        jdbc.update("DELETE FROM review_likes WHERE user_id = ?", fanId);
        jdbc.update("INSERT INTO review_likes (user_id, review_id, created_at) VALUES (?, ?, ?)",
                fanId, reviewId, Timestamp.valueOf(OTHER_LIKED_AT));
        assertThat(likedAt(jdbc, fanId, reviewId)).isEqualTo(OTHER_LIKED_AT);

        assertThat(indexDefinition(jdbc, "idx_review_likes_created_at"))
                .contains("(created_at)")
                .contains("WHERE (created_at IS NOT NULL)");
        assertThat(indexDefinition(jdbc, "idx_review_comments_created_at_live"))
                .contains("(created_at)")
                .contains("WHERE (deleted_at IS NULL)");
    }

    private LocalDateTime likedAt(JdbcTemplate jdbc, long userId, long reviewId) {
        Timestamp value = jdbc.queryForObject(
                "SELECT created_at FROM review_likes WHERE user_id = ? AND review_id = ?",
                Timestamp.class, userId, reviewId);
        return value == null ? null : value.toLocalDateTime();
    }

    private String indexDefinition(JdbcTemplate jdbc, String name) {
        return jdbc.queryForObject("SELECT indexdef FROM pg_indexes WHERE indexname = ?", String.class, name);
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
