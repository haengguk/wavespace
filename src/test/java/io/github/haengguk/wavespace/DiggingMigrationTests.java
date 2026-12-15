package io.github.haengguk.wavespace;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// V46 디깅 테이블이 기존 아티스트를 수집 대기로 두고, 대표곡·장르 인기곡·판단의 값과 연결 삭제 규칙을 지키는지 확인.
// V50 판단 출처에 취향 이웃이 더해지는지, V55 시드 종류가 기존 판단을 비워 둔 채 정해진 값만 받는지도 확인
class DiggingMigrationTests {

    private static final DockerImageName POSTGRES_IMAGE = DockerImageName.parse("postgres:16-alpine");
    private static final String INSERT_DIG_TRACK =
            "INSERT INTO artist_dig_tracks (artist_id, song_id, position) VALUES (?, ?, ?)";
    private static final String INSERT_GENRE_TOP =
            "INSERT INTO genre_top_tracks (genre, position, song_id, fetched_at) VALUES (?, ?, ?, LOCALTIMESTAMP)";
    private static final String INSERT_FEEDBACK = """
            INSERT INTO dig_feedback (user_id, song_id, action, source, seed_artist_id, via_user_id, via_list_id,
                                      created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, LOCALTIMESTAMP, LOCALTIMESTAMP)
            """;

    @Test
    void V46은_기존_아티스트를_대표곡_수집_대기로_두고_정해진_상태만_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "45").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            jdbc.update("INSERT INTO artists (itunes_artist_id, name, image_status, similar_status) "
                    + "VALUES (946001, '기존 가수', 'FOUND', 'FOUND')");

            flyway(postgres, "46").migrate();

            Map<String, Object> artist = jdbc.queryForMap(
                    "SELECT dig_status, dig_checked_at, similar_status FROM artists WHERE itunes_artist_id = 946001");
            assertThat(artist.get("dig_status")).isEqualTo("PENDING");
            assertThat(artist.get("dig_checked_at")).isNull();
            assertThat(artist.get("similar_status")).isEqualTo("FOUND");
            assertThatCode(() -> jdbc.update(
                    "UPDATE artists SET dig_status = 'BROKEN' WHERE itunes_artist_id = 946001"))
                    .hasMessageContaining("ck_artists_dig_status");
        }
    }

    @Test
    void 대표곡과_장르_인기곡은_순위와_곡이_겹치지_않고_아티스트를_지우면_대표곡도_지워진다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "46").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            long artist = artist(jdbc, 946101, "대표곡 가수");
            long first = song(jdbc, 9461001L);
            long second = song(jdbc, 9461002L);

            jdbc.update(INSERT_DIG_TRACK, artist, first, 1);
            jdbc.update(INSERT_DIG_TRACK, artist, second, 10);
            assertThatCode(() -> jdbc.update(INSERT_DIG_TRACK, artist, song(jdbc, 9461003L), 11))
                    .hasMessageContaining("ck_artist_dig_tracks_position");
            assertThatCode(() -> jdbc.update(INSERT_DIG_TRACK, artist, song(jdbc, 9461004L), 1))
                    .hasMessageContaining("uk_artist_dig_tracks_position");
            assertThatCode(() -> jdbc.update(INSERT_DIG_TRACK, artist, first, 2))
                    .hasMessageContaining("uk_artist_dig_tracks_song");

            // 같은 곡이 여러 장르 인기곡에 오를 수는 있으나 한 장르 안에서는 한 번
            jdbc.update(INSERT_GENRE_TOP, "JAZZ", 1, first);
            jdbc.update(INSERT_GENRE_TOP, "CLASSICAL", 1, first);
            jdbc.update(INSERT_GENRE_TOP, "JAZZ", 100, second);
            assertThatCode(() -> jdbc.update(INSERT_GENRE_TOP, "JAZZ", 101, song(jdbc, 9461005L)))
                    .hasMessageContaining("ck_genre_top_tracks_position");
            assertThatCode(() -> jdbc.update(INSERT_GENRE_TOP, "JAZZ", 2, first))
                    .hasMessageContaining("uk_genre_top_tracks_song");
            assertThatCode(() -> jdbc.update(INSERT_GENRE_TOP, "JAZZ", 1, song(jdbc, 9461006L)))
                    .hasMessageContaining("uk_genre_top_tracks_position");

            jdbc.update("DELETE FROM artists WHERE id = ?", artist);

            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM artist_dig_tracks", Integer.class)).isZero();
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM songs WHERE id IN (?, ?)", Integer.class,
                    first, second)).isEqualTo(2);
        }
    }

    @Test
    void 디깅_판단은_사용자_곡당_하나이고_출처가_지워지면_판단은_남고_출처만_비워진다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "46").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            long digger = user(jdbc, "digger");
            long friend = user(jdbc, "friend");
            long curator = user(jdbc, "curator");
            long seed = artist(jdbc, 946201, "시드 가수");
            long list = jdbc.queryForObject("INSERT INTO lists (user_id, title, created_at, updated_at) "
                    + "VALUES (?, '새벽 산책', LOCALTIMESTAMP, LOCALTIMESTAMP) RETURNING id", Long.class, curator);
            long similarSong = song(jdbc, 9462001L);
            long friendSong = song(jdbc, 9462002L);
            long listSong = song(jdbc, 9462003L);
            long chartSong = song(jdbc, 9462004L);

            jdbc.update(INSERT_FEEDBACK, digger, similarSong, "SAVE", "SIMILAR_ARTIST", seed, null, null);
            jdbc.update(INSERT_FEEDBACK, digger, friendSong, "RATE", "FRIEND_RATING", null, friend, null);
            jdbc.update(INSERT_FEEDBACK, digger, listSong, "SKIP", "LIST_NEIGHBOR", null, null, list);
            // 서버 검증에 실패한 출처는 비워서 저장
            jdbc.update(INSERT_FEEDBACK, digger, chartSong, "SKIP", null, null, null, null);

            assertThatCode(() -> jdbc.update(INSERT_FEEDBACK, digger, song(jdbc, 9462005L), "LIKE", null, null,
                    null, null)).hasMessageContaining("ck_dig_feedback_action");
            assertThatCode(() -> jdbc.update(INSERT_FEEDBACK, digger, song(jdbc, 9462006L), "SAVE", "GUESS", null,
                    null, null)).hasMessageContaining("ck_dig_feedback_source");
            assertThatThrownBy(() -> jdbc.update(INSERT_FEEDBACK, digger, chartSong, "SAVE", "CHART", null, null,
                    null)).isInstanceOf(DataIntegrityViolationException.class)
                    .hasMessageContaining("uk_dig_feedback_user_song");

            // 같은 곡을 다시 판단하면 유니크 충돌 없이 기존 행 갱신
            jdbc.update("""
                    INSERT INTO dig_feedback (user_id, song_id, action, source, created_at, updated_at)
                    VALUES (?, ?, 'SAVE', 'CHART', LOCALTIMESTAMP, LOCALTIMESTAMP)
                    ON CONFLICT (user_id, song_id) DO UPDATE
                    SET action = EXCLUDED.action, source = EXCLUDED.source, updated_at = EXCLUDED.updated_at
                    """, digger, chartSong);
            assertThat(jdbc.queryForList("SELECT action FROM dig_feedback WHERE user_id = ? AND song_id = ?",
                    String.class, digger, chartSong)).containsExactly("SAVE");

            jdbc.update("DELETE FROM artists WHERE id = ?", seed);
            jdbc.update("DELETE FROM users WHERE id = ?", friend);
            jdbc.update("DELETE FROM lists WHERE id = ?", list);

            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM dig_feedback WHERE user_id = ?", Integer.class,
                    digger)).isEqualTo(4);
            assertThat(jdbc.queryForObject("""
                    SELECT COUNT(*) FROM dig_feedback
                    WHERE seed_artist_id IS NOT NULL OR via_user_id IS NOT NULL OR via_list_id IS NOT NULL
                    """, Integer.class)).isZero();
            assertThat(jdbc.queryForList("SELECT source FROM dig_feedback WHERE song_id IN (?, ?, ?) ORDER BY id",
                    String.class, similarSong, friendSong, listSong))
                    .containsExactly("SIMILAR_ARTIST", "FRIEND_RATING", "LIST_NEIGHBOR");
        }
    }

    @Test
    void V50은_기존_판단의_출처를_그대로_두고_취향_이웃_출처를_더_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "49").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            long digger = user(jdbc, "digger");
            long neighbor = user(jdbc, "neighbor");
            // V47까지의 목록 전부. CONCERT_ARTIST는 쓰지 않지만 목록에는 남아 있음
            List<String> earlier = List.of("SIMILAR_ARTIST", "KNOWN_ARTIST", "FRIEND_RATING", "LIST_NEIGHBOR",
                    "GENRE_TOP", "CONCERT_ARTIST", "GENRE_CHART", "GENRE_CATALOG", "CHART", "LABEL_MATE",
                    "FAN_RATING");
            for (int index = 0; index < earlier.size(); index++) {
                jdbc.update(INSERT_FEEDBACK, digger, song(jdbc, 9502001L + index), "SKIP", earlier.get(index), null,
                        null, null);
            }
            jdbc.update(INSERT_FEEDBACK, digger, song(jdbc, 9502020L), "SKIP", null, null, null, null);
            long neighborSong = song(jdbc, 9502030L);
            assertThatCode(() -> jdbc.update(INSERT_FEEDBACK, digger, neighborSong, "SAVE", "TASTE_NEIGHBOR", null,
                    neighbor, null)).hasMessageContaining("ck_dig_feedback_source");

            flyway(postgres, "50").migrate();

            jdbc.update(INSERT_FEEDBACK, digger, neighborSong, "SAVE", "TASTE_NEIGHBOR", null, neighbor, null);
            assertThatCode(() -> jdbc.update(INSERT_FEEDBACK, digger, song(jdbc, 9502040L), "SAVE", "GUESS", null,
                    null, null)).hasMessageContaining("ck_dig_feedback_source");
            List<String> expected = new ArrayList<>(earlier);
            expected.add(null);
            expected.add("TASTE_NEIGHBOR");
            assertThat(jdbc.queryForList("SELECT source FROM dig_feedback WHERE user_id = ? ORDER BY id",
                    String.class, digger)).containsExactlyElementsOf(expected);
            assertThat(jdbc.queryForObject("SELECT via_user_id FROM dig_feedback WHERE song_id = ?", Long.class,
                    neighborSong)).isEqualTo(neighbor);
        }
    }

    @Test
    void V55는_기존_판단의_시드_종류를_비워_두고_정해진_종류만_받는다() {
        try (PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(POSTGRES_IMAGE)) {
            postgres.start();
            flyway(postgres, "54").migrate();
            JdbcTemplate jdbc = jdbc(postgres);
            long digger = user(jdbc, "digger");
            long seed = artist(jdbc, 955001, "시드 가수");
            long earlierSong = song(jdbc, 9550001L);
            jdbc.update(INSERT_FEEDBACK, digger, earlierSong, "SAVE", "SIMILAR_ARTIST", seed, null, null);

            flyway(postgres, "55").migrate();

            Map<String, Object> earlier = jdbc.queryForMap(
                    "SELECT action, source, seed_artist_id, seed_kind FROM dig_feedback WHERE song_id = ?", earlierSong);
            assertThat(earlier).containsEntry("action", "SAVE").containsEntry("source", "SIMILAR_ARTIST")
                    .containsEntry("seed_artist_id", seed).containsEntry("seed_kind", null);
            for (String kind : List.of("RATING", "PICK", "LISTEN_LATER", "DIG_SAVE", "SEED")) {
                jdbc.update("UPDATE dig_feedback SET seed_kind = ? WHERE song_id = ?", kind, earlierSong);
            }
            assertThatCode(() -> jdbc.update("UPDATE dig_feedback SET seed_kind = 'GUESS' WHERE song_id = ?",
                    earlierSong)).hasMessageContaining("ck_dig_feedback_seed_kind");
        }
    }

    private long user(JdbcTemplate jdbc, String username) {
        return jdbc.queryForObject("INSERT INTO users (username, password, created_at, signup_method) "
                + "VALUES (?, 'hash', LOCALTIMESTAMP, 'PASSWORD') RETURNING id", Long.class, username);
    }

    private long artist(JdbcTemplate jdbc, long itunesArtistId, String name) {
        return jdbc.queryForObject("INSERT INTO artists (itunes_artist_id, name) VALUES (?, ?) RETURNING id",
                Long.class, itunesArtistId, name);
    }

    private long song(JdbcTemplate jdbc, long itunesTrackId) {
        return jdbc.queryForObject("INSERT INTO songs (itunes_track_id, title, release_year, like_count, "
                + "average_rating, review_count) VALUES (?, '곡', 2020, 0, 0, 0) RETURNING id", Long.class,
                itunesTrackId);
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
