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

// V14까지 적용한 DB에서 곡이 없는 리뷰는 V15를 중단시키고 데이터를 지우지 않는지, 적용 후 제약이 동작하는지 확인
@Testcontainers
class AlbumMigrationTests {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));

    @Test
    void 곡이_없는_리뷰가_있으면_V15가_중단되고_데이터는_남는다() {
        flyway("14").migrate();
        JdbcTemplate jdbc = jdbc();
        jdbc.update("INSERT INTO users (username, password) VALUES ('album-orphan', 'x')");
        long userId = jdbc.queryForObject("SELECT id FROM users WHERE username = 'album-orphan'", Long.class);
        jdbc.update("INSERT INTO reviews (user_id, rating_half, created_at, like_count) "
                + "VALUES (?, 8, CURRENT_TIMESTAMP, 0)", userId);

        assertThatThrownBy(() -> flyway("15").migrate()).hasMessageContaining("V15");

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM reviews", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'albums'
                """, Integer.class)).isZero();

        // 사용자가 데이터를 정리한 뒤에는 다시 적용 가능하고, 제약이 곡 또는 앨범 하나만 허용
        jdbc.update("DELETE FROM reviews");
        flyway("15").migrate();
        jdbc.update("INSERT INTO songs (title, release_year, like_count, average_rating, review_count) "
                + "VALUES ('곡', 2020, 0, 0, 0)");
        jdbc.update("INSERT INTO albums (itunes_collection_id, title, created_at) "
                + "VALUES (500, '앨범', CURRENT_TIMESTAMP)");
        long songId = jdbc.queryForObject("SELECT id FROM songs LIMIT 1", Long.class);
        long albumId = jdbc.queryForObject("SELECT id FROM albums LIMIT 1", Long.class);

        insertReview(jdbc, userId, songId, null, "NULL");
        insertReview(jdbc, userId, null, albumId, "NULL");
        assertThatThrownBy(() -> insertReview(jdbc, userId, songId, albumId, "NULL"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> insertReview(jdbc, userId, null, null, "NULL"))
                .isInstanceOf(DataIntegrityViolationException.class);
        // 살아 있는 리뷰만 사용자·앨범당 하나. 삭제된 리뷰는 제외
        assertThatThrownBy(() -> insertReview(jdbc, userId, null, albumId, "NULL"))
                .isInstanceOf(DataIntegrityViolationException.class);
        insertReview(jdbc, userId, null, albumId, "CURRENT_TIMESTAMP");
        assertThatThrownBy(() -> jdbc.update("INSERT INTO albums (itunes_collection_id, title, created_at) "
                + "VALUES (500, '중복', CURRENT_TIMESTAMP)")).isInstanceOf(DataIntegrityViolationException.class);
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

    private void insertReview(JdbcTemplate jdbc, long userId, Long songId, Long albumId, String deletedAt) {
        jdbc.update("INSERT INTO reviews (user_id, song_id, album_id, rating_half, created_at, like_count, deleted_at) "
                + "VALUES (?, ?, ?, 8, CURRENT_TIMESTAMP, 0, " + deletedAt + ")", userId, songId, albumId);
    }
}
