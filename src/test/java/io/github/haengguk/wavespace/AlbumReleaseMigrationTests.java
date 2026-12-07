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

// V36까지 적용한 DB의 앨범이 V37 뒤 이름 끝으로 발매 형태를 얻는지 확인. 다른 트랙의 V34·V35는 있으면 함께 적용
@Testcontainers
class AlbumReleaseMigrationTests {

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));

    @Test
    void V37은_기존_앨범의_발매_형태를_이름으로_채우고_발매일은_비워_둔다() {
        flyway("36").migrate();
        JdbcTemplate jdbc = jdbc();
        String album = "INSERT INTO albums (itunes_collection_id, title, release_year, created_at) "
                + "VALUES (?, ?, 2024, CURRENT_TIMESTAMP)";
        jdbc.update(album, 1L, "Supernova - Single");
        jdbc.update(album, 2L, "Whiplash - EP");
        jdbc.update(album, 3L, "Armageddon");
        jdbc.update(album, 4L, "Live - Single Night");
        jdbc.update("INSERT INTO artists (itunes_artist_id, name) VALUES (10, '가수')");

        flyway("37").migrate();

        assertThat(recordType(jdbc, 1L)).isEqualTo("SINGLE");
        assertThat(recordType(jdbc, 2L)).isEqualTo("EP");
        assertThat(recordType(jdbc, 3L)).isEqualTo("ALBUM");
        assertThat(recordType(jdbc, 4L)).isEqualTo("ALBUM");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM albums WHERE release_date IS NULL", Integer.class))
                .isEqualTo(4);
        assertThat(jdbc.queryForObject("SELECT releases_checked_at FROM artists WHERE itunes_artist_id = 10",
                Object.class)).isNull();

        // 새 행은 날짜와 형태 없이도 들어가고, 정해진 형태 밖의 값은 막힘
        jdbc.update("INSERT INTO albums (itunes_collection_id, title, created_at) VALUES (5, '새 앨범', CURRENT_TIMESTAMP)");
        assertThat(recordType(jdbc, 5L)).isNull();
        assertThatThrownBy(() -> jdbc.update("UPDATE albums SET record_type = 'LP' WHERE itunes_collection_id = 3"))
                .isInstanceOf(DataIntegrityViolationException.class);

        assertThat(jdbc.queryForObject("SELECT indexdef FROM pg_indexes WHERE indexname = 'idx_albums_release_date'",
                String.class))
                .contains("(release_date DESC)")
                .contains("WHERE (release_date IS NOT NULL)");
    }

    private String recordType(JdbcTemplate jdbc, long collectionId) {
        return jdbc.queryForObject("SELECT record_type FROM albums WHERE itunes_collection_id = ?",
                String.class, collectionId);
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
