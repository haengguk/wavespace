package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

// V57이 MBID만 있고 위키데이터 항목이 없는 아티스트만 다시 확인 대기로 돌리는지 확인
class ArtistRecheckMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");
    private static final String MBID = "6533674b-9d30-4328-bdfe-92318e12e53a";

    @Test
    void V57은_MBID만_있는_아티스트의_정보만_대기로_돌리고_사진은_그대로_둔다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "56").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            insert(jdbc, 957001, MBID, null, "NONE");
            insert(jdbc, 957002, MBID, "Q1", "FOUND");
            insert(jdbc, 957003, MBID, "Q2", "NONE");
            insert(jdbc, 957004, null, null, "NONE");

            flyway(postgres, "57").migrate();

            assertThat(jdbc.queryForList("SELECT itunes_artist_id FROM artists WHERE info_status = 'PENDING' "
                    + "AND info_checked_at IS NULL", Long.class)).isEqualTo(List.of(957001L));
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM artists WHERE image_status = 'NONE' "
                    + "AND image_checked_at IS NOT NULL", Integer.class)).isEqualTo(4);
        }
    }

    private static void insert(JdbcTemplate jdbc, long itunesArtistId, String mbid, String wikidataId,
            String infoStatus) {
        jdbc.update("""
                INSERT INTO artists (itunes_artist_id, name, musicbrainz_id, mbid_source, wikidata_id,
                                     image_status, image_checked_at, info_status, info_checked_at)
                VALUES (?, '가수', ?, ?, ?, 'NONE', LOCALTIMESTAMP, ?, LOCALTIMESTAMP)
                """, itunesArtistId, mbid, mbid == null ? null : "MUSICBRAINZ_URL", wikidataId, infoStatus);
    }

    private static Flyway flyway(PostgreSQLContainer<?> postgres, String target) {
        return Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .target(target)
                .load();
    }

    private static JdbcTemplate jdbc(PostgreSQLContainer<?> postgres) {
        return new JdbcTemplate(new DriverManagerDataSource(
                postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword()));
    }
}
