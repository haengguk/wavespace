package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

// V52 뒤 곡·앨범 리뷰 탭의 부분 인덱스가 정의대로 생기는지, 별점 필터 조회도 정렬 단계 없이 그 인덱스를 읽는지 확인
@Testcontainers
class ReviewSortIndexMigrationTests {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));

    @Test
    void V52는_곡과_앨범_리뷰의_최신순과_인기순_부분_인덱스를_만들고_별점_필터_조회가_그_순서를_그대로_쓴다() {
        flyway("52").migrate();
        SingleConnectionDataSource dataSource = new SingleConnectionDataSource(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword(), true);
        try {
            JdbcTemplate jdbc = new JdbcTemplate(dataSource);

            assertThat(indexDefinition(jdbc, "idx_reviews_song_created_live"))
                    .contains("ON public.reviews")
                    .contains("(song_id, created_at DESC, id DESC)")
                    .contains("WHERE (deleted_at IS NULL)");
            assertThat(indexDefinition(jdbc, "idx_reviews_song_likes_live"))
                    .contains("ON public.reviews")
                    .contains("(song_id, like_count DESC, id DESC)")
                    .contains("WHERE (deleted_at IS NULL)");
            assertThat(indexDefinition(jdbc, "idx_reviews_album_created_live"))
                    .contains("ON public.reviews")
                    .contains("(album_id, created_at DESC, id DESC)")
                    .contains("WHERE (deleted_at IS NULL)");
            assertThat(indexDefinition(jdbc, "idx_reviews_album_likes_live"))
                    .contains("ON public.reviews")
                    .contains("(album_id, like_count DESC, id DESC)")
                    .contains("WHERE (deleted_at IS NULL)");

            // 빈 표는 순차 탐색이 더 싸게 잡히므로 인덱스 경로만 남겨 계획 모양만 확인
            jdbc.execute("SET enable_seqscan = off");
            jdbc.execute("SET enable_bitmapscan = off");
            assertThat(plan(jdbc, "song_id", "created_at DESC, id DESC"))
                    .anyMatch(line -> line.contains("idx_reviews_song_created_live"))
                    .noneMatch(line -> line.contains("Sort"));
            assertThat(plan(jdbc, "song_id", "like_count DESC, id DESC"))
                    .anyMatch(line -> line.contains("idx_reviews_song_likes_live"))
                    .noneMatch(line -> line.contains("Sort"));
            assertThat(plan(jdbc, "album_id", "created_at DESC, id DESC"))
                    .anyMatch(line -> line.contains("idx_reviews_album_created_live"))
                    .noneMatch(line -> line.contains("Sort"));
            assertThat(plan(jdbc, "album_id", "like_count DESC, id DESC"))
                    .anyMatch(line -> line.contains("idx_reviews_album_likes_live"))
                    .noneMatch(line -> line.contains("Sort"));
        } finally {
            dataSource.destroy();
        }
    }

    private List<String> plan(JdbcTemplate jdbc, String targetColumn, String orderBy) {
        return jdbc.queryForList("EXPLAIN SELECT id FROM reviews WHERE " + targetColumn + " = 1 AND rating_half = 8 "
                + "AND deleted_at IS NULL ORDER BY " + orderBy + " LIMIT 21", String.class);
    }

    private String indexDefinition(JdbcTemplate jdbc, String name) {
        return jdbc.queryForObject("SELECT indexdef FROM pg_indexes WHERE indexname = ?", String.class, name);
    }

    private Flyway flyway(String target) {
        return Flyway.configure()
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword())
                .locations("classpath:db/migration")
                .target(target)
                .load();
    }
}
