package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// V19까지 적용한 DB의 보관함 행이 V20 뒤 나중에 듣기로 그대로 옮겨지고, 새 제약이 동작하는지 확인
class ListenMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");

    @Test
    void V20은_보관함_행을_지우지_않고_나중에_듣기로_옮기며_들은_기록_제약을_건다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "19").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('ll-a', 'x'), ('ll-b', 'x')");
            long userA = idOf(jdbc, "users", "username", "ll-a");
            long userB = idOf(jdbc, "users", "username", "ll-b");
            jdbc.update("INSERT INTO songs (title, release_year, like_count, average_rating, review_count) "
                    + "VALUES ('곡1', 2020, 0, 0, 0), ('곡2', 2021, 0, 0, 0)");
            List<Long> songs = jdbc.queryForList("SELECT id FROM songs ORDER BY id", Long.class);
            jdbc.update("INSERT INTO favorites (user_id, song_id) VALUES (?, ?), (?, ?), (?, ?)",
                    userA, songs.get(0), userA, songs.get(1), userB, songs.get(0));
            List<Long> favoriteIds = jdbc.queryForList("SELECT id FROM favorites ORDER BY id", Long.class);

            flyway(postgres, "20").migrate();

            // 이름만 바뀌고 행과 식별자는 그대로
            assertThat(jdbc.queryForObject("SELECT to_regclass('favorites')", Object.class)).isNull();
            assertThat(jdbc.queryForList("SELECT id FROM listen_later ORDER BY id", Long.class))
                    .isEqualTo(favoriteIds);
            assertThat(jdbc.queryForList(
                    "SELECT user_id || ':' || song_id FROM listen_later ORDER BY id", String.class))
                    .containsExactly(userA + ":" + songs.get(0), userA + ":" + songs.get(1),
                            userB + ":" + songs.get(0));
            assertThat(jdbc.queryForObject(
                    "SELECT COUNT(*) FROM listen_later WHERE created_at IS NULL OR album_id IS NOT NULL",
                    Integer.class)).isZero();

            // 곡 중복은 부분 유니크 인덱스로 계속 막힘
            assertThatThrownBy(() -> jdbc.update(
                    "INSERT INTO listen_later (user_id, song_id, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)",
                    userA, songs.get(0))).isInstanceOf(DataIntegrityViolationException.class);

            // 앨범도 담을 수 있고 중복은 막히며, 곡과 앨범은 정확히 하나만 허용
            jdbc.update("INSERT INTO albums (itunes_collection_id, title, created_at) "
                    + "VALUES (900, '앨범', CURRENT_TIMESTAMP)");
            long albumId = idOf(jdbc, "albums", "itunes_collection_id", 900);
            String insertAlbum = "INSERT INTO listen_later (user_id, album_id, created_at) "
                    + "VALUES (?, ?, CURRENT_TIMESTAMP)";
            jdbc.update(insertAlbum, userA, albumId);
            assertThatThrownBy(() -> jdbc.update(insertAlbum, userA, albumId))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update(
                    "INSERT INTO listen_later (user_id, created_at) VALUES (?, CURRENT_TIMESTAMP)", userB))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update(
                    "INSERT INTO listen_later (user_id, song_id, album_id, created_at) "
                            + "VALUES (?, ?, ?, CURRENT_TIMESTAMP)", userB, songs.get(1), albumId))
                    .isInstanceOf(DataIntegrityViolationException.class);

            // 들은 기록은 같은 날 중복만 막고 다른 날과 다른 사용자는 허용
            String insertListen = "INSERT INTO listens (user_id, song_id, listened_on, created_at) "
                    + "VALUES (?, ?, ?::date, CURRENT_TIMESTAMP)";
            jdbc.update(insertListen, userA, songs.get(0), "2026-11-30");
            jdbc.update(insertListen, userA, songs.get(0), "2026-11-29");
            jdbc.update(insertListen, userB, songs.get(0), "2026-11-30");
            assertThatThrownBy(() -> jdbc.update(insertListen, userA, songs.get(0), "2026-11-30"))
                    .isInstanceOf(DataIntegrityViolationException.class);
            jdbc.update("INSERT INTO listens (user_id, album_id, listened_on, created_at) "
                    + "VALUES (?, ?, '2026-11-30', CURRENT_TIMESTAMP)", userA, albumId);
            assertThatThrownBy(() -> jdbc.update("INSERT INTO listens (user_id, listened_on, created_at) "
                    + "VALUES (?, '2026-11-30', CURRENT_TIMESTAMP)", userA))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThat(jdbc.queryForObject("SELECT relisten FROM listens LIMIT 1", Boolean.class)).isFalse();
        }
    }

    @Test
    void V20은_사용자나_곡이_비어_있는_보관함_행이_있으면_데이터를_건드리지_않고_중단한다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "19").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO users (username, password) VALUES ('ll-null', 'x')");
            long userId = idOf(jdbc, "users", "username", "ll-null");
            jdbc.update("INSERT INTO favorites (user_id, song_id) VALUES (?, NULL)", userId);

            assertThatThrownBy(() -> flyway(postgres, "20").migrate())
                    .isInstanceOf(FlywayException.class)
                    .hasMessageContaining("V20 중단");

            // 트랜잭션이 되돌려져 원래 테이블과 행이 그대로 남음
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM favorites", Integer.class)).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT to_regclass('listen_later')", Object.class)).isNull();
            assertThat(jdbc.queryForObject("SELECT to_regclass('listens')", Object.class)).isNull();
        }
    }

    private long idOf(JdbcTemplate jdbc, String table, String column, Object value) {
        return jdbc.queryForObject("SELECT id FROM " + table + " WHERE " + column + " = ?", Long.class, value);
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
