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

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// V13까지 적용한 DB에 1~5점 리뷰를 넣은 뒤 V14를 적용해, 반 단위 정수로 변환되고 범위 밖 값은 막히는지 확인
@Testcontainers
class HalfStarRatingMigrationTests {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));

    @Test
    void 기존_1에서_5점은_2에서_10으로_바뀌고_범위_밖_값은_CHECK에_막힌다() {
        flyway("13").migrate();
        JdbcTemplate jdbc = new JdbcTemplate(new DriverManagerDataSource(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword()));
        jdbc.update("INSERT INTO users (username, password) VALUES ('half-user', 'x')");
        long userId = jdbc.queryForObject("SELECT id FROM users WHERE username = 'half-user'", Long.class);
        for (int rating = 1; rating <= 5; rating++) {
            insertReview(jdbc, userId, "rating", rating);
        }

        flyway("14").migrate();

        assertThat(jdbc.queryForList("SELECT rating_half FROM reviews ORDER BY rating_half", Integer.class))
                .containsExactly(2, 4, 6, 8, 10);
        // 이전 이름의 컬럼은 남지 않음
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_name = 'reviews' AND column_name = 'rating'
                """, Integer.class)).isZero();
        for (int outOfRange : List.of(0, 11, -1)) {
            assertThatThrownBy(() -> insertReview(jdbc, userId, "rating_half", outOfRange))
                    .isInstanceOf(DataIntegrityViolationException.class);
        }
        insertReview(jdbc, userId, "rating_half", 1);
        insertReview(jdbc, userId, "rating_half", 10);
    }

    private Flyway flyway(String target) {
        return Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration")
                .target(target)
                .load();
    }

    private void insertReview(JdbcTemplate jdbc, long userId, String ratingColumn, int value) {
        jdbc.update("INSERT INTO reviews (user_id, " + ratingColumn + ", created_at, like_count) "
                + "VALUES (?, ?, CURRENT_TIMESTAMP, 0)", userId, value);
    }
}
