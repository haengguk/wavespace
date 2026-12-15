package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

// V49 취향 이웃이 쌍마다 두 줄로 들어가고 자기 자신·범위 밖 퍼센트·없는 사용자를 막으며, 순위 인덱스 순서로 읽히는지 확인
class TasteNeighborMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");
    private static final String INSERT = """
            INSERT INTO taste_neighbors (user_id, neighbor_id, overlap_count, gap_half, match_percent, rank_score,
                                         calculated_at)
            VALUES (?, ?, ?, ?, ?, ?, LOCALTIMESTAMP)
            """;

    @Test
    void 쌍마다_두_줄로_들어가고_자기_자신과_범위_밖_퍼센트와_없는_사용자는_막는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres).migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            long me = user(jdbc, "me");
            long other = user(jdbc, "other");

            // 8팀, 0.5점 차 → 80%, 순위 점수 80 × 8 / 13
            jdbc.update(INSERT, me, other, 8, new BigDecimal("1.00"), 80, new BigDecimal("49.23"));
            jdbc.update(INSERT, other, me, 8, new BigDecimal("1.00"), 80, new BigDecimal("49.23"));

            assertThatCode(() -> jdbc.update(INSERT, me, other, 9, BigDecimal.ONE, 80, BigDecimal.TEN))
                    .hasMessageContaining("pk_taste_neighbors");
            assertThatCode(() -> jdbc.update(INSERT, me, me, 5, BigDecimal.ZERO, 100, BigDecimal.TEN))
                    .hasMessageContaining("ck_taste_neighbors_not_self");
            assertThatCode(() -> jdbc.update(INSERT, me, user(jdbc, "over"), 5, BigDecimal.ZERO, 101, BigDecimal.TEN))
                    .hasMessageContaining("ck_taste_neighbors_percent");
            assertThatCode(() -> jdbc.update(INSERT, me, user(jdbc, "under"), 5, BigDecimal.ZERO, -1, BigDecimal.TEN))
                    .hasMessageContaining("ck_taste_neighbors_percent");
            assertThatCode(() -> jdbc.update(INSERT, me, 999_999L, 5, BigDecimal.ZERO, 100, BigDecimal.TEN))
                    .hasMessageContaining("fk_taste_neighbors_neighbor");
            assertThatCode(() -> jdbc.update(INSERT, 999_999L, me, 5, BigDecimal.ZERO, 100, BigDecimal.TEN))
                    .hasMessageContaining("fk_taste_neighbors_user");

            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM taste_neighbors", Integer.class)).isEqualTo(2);
        }
    }

    @Test
    void 별점_차는_소수_둘째_자리로_줄어_저장되고_가장_큰_값도_들어간다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres).migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            long me = user(jdbc, "me");
            long near = user(jdbc, "near");
            long far = user(jdbc, "far");
            long many = user(jdbc, "many");

            // 6팀, 반 단위 차 4/3 → 73%, 순위 점수 73 × 6 / 11. 퍼센트는 계산할 때 줄이기 전 값으로 정함
            jdbc.update(INSERT, me, near, 6, new BigDecimal("1.3333333"), 73, new BigDecimal("39.8181"));
            // 별점 차 최대 4.5점 = 반 단위 9
            jdbc.update(INSERT, me, far, 5, new BigDecimal("9"), 0, BigDecimal.ZERO);
            // 순위 점수는 겹침이 아무리 많아도 100 미만. 1000팀·100% → 99.50
            jdbc.update(INSERT, me, many, 1000, BigDecimal.ZERO, 100, new BigDecimal("99.502"));

            assertThat(value(jdbc, "gap_half", near)).isEqualByComparingTo("1.33");
            assertThat(value(jdbc, "rank_score", near)).isEqualByComparingTo("39.82");
            assertThat(value(jdbc, "gap_half", far)).isEqualByComparingTo("9");
            assertThat(value(jdbc, "rank_score", many)).isEqualByComparingTo("99.50");
        }
    }

    @Test
    void 내_이웃은_순위_인덱스로_가까운_순서대로_읽힌다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres).migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            long me = user(jdbc, "me");
            long second = user(jdbc, "second");
            long first = user(jdbc, "first");
            long tieLater = user(jdbc, "tie-later");
            long tieEarlier = user(jdbc, "tie-earlier");
            jdbc.update(INSERT, me, second, 30, new BigDecimal("1.50"), 70, new BigDecimal("60.00"));
            jdbc.update(INSERT, me, first, 8, new BigDecimal("0.20"), 96, new BigDecimal("70.00"));
            // 같은 점수는 상대 번호 순
            jdbc.update(INSERT, me, tieLater, 5, new BigDecimal("1.00"), 80, new BigDecimal("40.00"));
            jdbc.update(INSERT, me, tieEarlier, 5, new BigDecimal("1.00"), 80, new BigDecimal("40.00"));
            // 다른 사람의 줄은 섞이지 않음
            jdbc.update(INSERT, second, me, 30, new BigDecimal("1.50"), 70, new BigDecimal("60.00"));

            String neighbors = "SELECT neighbor_id FROM taste_neighbors WHERE user_id = ? "
                    + "ORDER BY rank_score DESC, neighbor_id";
            assertThat(jdbc.queryForList(neighbors, Long.class, me))
                    .containsExactly(first, second, Math.min(tieLater, tieEarlier), Math.max(tieLater, tieEarlier));

            // 행이 적으면 순차·비트맵 탐색이 이기므로 끄고 인덱스만으로 정렬 없이 읽을 수 있는지 확인
            List<String> plan = jdbc.execute((Connection connection) -> {
                try (Statement statement = connection.createStatement()) {
                    statement.execute("SET enable_seqscan = off");
                    statement.execute("SET enable_bitmapscan = off");
                }
                try (PreparedStatement statement = connection.prepareStatement("EXPLAIN " + neighbors)) {
                    statement.setLong(1, me);
                    List<String> lines = new ArrayList<>();
                    try (ResultSet rows = statement.executeQuery()) {
                        while (rows.next()) {
                            lines.add(rows.getString(1));
                        }
                    }
                    return lines;
                }
            });
            assertThat(String.join("\n", plan)).contains("idx_taste_neighbors_rank").doesNotContain("Sort");
        }
    }

    private BigDecimal value(JdbcTemplate jdbc, String column, long neighborId) {
        return jdbc.queryForObject("SELECT " + column + " FROM taste_neighbors WHERE neighbor_id = ?",
                BigDecimal.class, neighborId);
    }

    private long user(JdbcTemplate jdbc, String username) {
        return jdbc.queryForObject("INSERT INTO users (username, password, created_at, signup_method) "
                + "VALUES (?, 'hash', LOCALTIMESTAMP, 'PASSWORD') RETURNING id", Long.class, username);
    }

    private JdbcTemplate jdbc(PostgreSQLContainer<?> postgres) {
        return new JdbcTemplate(new DriverManagerDataSource(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword()));
    }

    private Flyway flyway(PostgreSQLContainer<?> postgres) {
        return Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration")
                .target("49")
                .load();
    }
}
