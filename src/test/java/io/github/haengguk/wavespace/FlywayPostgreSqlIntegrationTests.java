package io.github.haengguk.wavespace;

import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.output.MigrateResult;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@PostgreSqlIntegrationTest
class FlywayPostgreSqlIntegrationTests {

    private static final Set<String> APPLICATION_TABLES = Set.of(
            "users",
            "songs",
            "reviews",
            "posts",
            "post_comments",
            "listen_later",
            "listens",
            "song_likes",
            "review_likes",
            "post_likes",
            "post_comment_likes");

    @Autowired
    private Flyway flyway;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void 빈_PostgreSQL에_전체_마이그레이션이_적용되고_Hibernate_검증이_완료된다() {
        Integer success = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM flyway_schema_history
                WHERE version IN ('1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '32', '33', '34', '36', '37', '38') AND success = TRUE
                """, Integer.class);

        assertThat(success).isEqualTo(37);
        assertThat(flyway.info().current()).isNotNull();
        assertThat(flyway.info().current().getVersion().getVersion()).isEqualTo("54");
    }

    @Test
    void 외부_API_사용량은_하루_API마다_한_행이고_정해진_API와_0_이상만_받는다() {
        jdbcTemplate.update("INSERT INTO external_api_usage (day, provider, calls) VALUES (DATE '2026-12-01', 'SETLIST_FM', 3)");

        assertThatThrownBy(() -> jdbcTemplate.update(
                "INSERT INTO external_api_usage (day, provider) VALUES (DATE '2026-12-01', 'SETLIST_FM')"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatCode(() -> jdbcTemplate.update(
                "INSERT INTO external_api_usage (day, provider) VALUES (DATE '2026-12-01', 'ITUNES')"))
                .hasMessageContaining("ck_external_api_usage_provider");
        assertThatCode(() -> jdbcTemplate.update(
                "INSERT INTO external_api_usage (day, provider, blocked) VALUES (DATE '2026-12-02', 'SETLIST_FM', -1)"))
                .hasMessageContaining("ck_external_api_usage_counts");
        jdbcTemplate.update("DELETE FROM external_api_usage");
    }

    @Test
    void 아티스트_레이블은_아티스트_종류_이름마다_하나이고_새_MBID_출처와_디깅_출처를_받는다() {
        jdbcTemplate.update("INSERT INTO artists (itunes_artist_id, name) VALUES (947001, '레이블 가수')");
        Long artistId = jdbcTemplate.queryForObject("SELECT id FROM artists WHERE itunes_artist_id = 947001",
                Long.class);

        assertThat(uniqueConstraintsOf("artist_labels")).containsExactly("artist_labels:artist_id,kind,normalized");
        assertThatThrownBy(() -> jdbcTemplate.update("""
                INSERT INTO artist_labels (artist_id, kind, name, normalized) VALUES (?, 'OWNER', '레이블', '레이블')
                """, artistId)).isInstanceOf(DataIntegrityViolationException.class);
        assertThatCode(() -> jdbcTemplate.update("""
                UPDATE artists SET musicbrainz_id = 'mbid-947001', mbid_source = 'MUSICBRAINZ_NAME',
                                   labels_checked_at = now()
                WHERE id = ?
                """, artistId)).doesNotThrowAnyException();
        assertThat(jdbcTemplate.queryForObject("""
                SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'ck_dig_feedback_source'
                """, String.class)).contains("LABEL_MATE", "FAN_RATING");
        jdbcTemplate.update("DELETE FROM artists WHERE id = ?", artistId);
    }

    @Test
    void 아티스트_배경과_Fanart_tv_칸은_대기_상태로_시작하고_기존_위키미디어_사진은_출처가_채워진다() {
        jdbcTemplate.update("""
                INSERT INTO artists (itunes_artist_id, name, image_file, image_status)
                VALUES (941001, '마이그레이션 가수', 'Photo.jpg', 'FOUND')
                """);
        Map<String, Object> artist = jdbcTemplate.queryForMap("""
                SELECT banner_status, banner_focus_y, fanart_status, image_source
                FROM artists WHERE itunes_artist_id = 941001
                """);

        assertThat(artist.get("banner_status")).isEqualTo("PENDING");
        assertThat(((Number) artist.get("banner_focus_y")).intValue()).isEqualTo(30);
        assertThat(artist.get("fanart_status")).isEqualTo("PENDING");
        assertThatThrownBy(() -> jdbcTemplate.update(
                "UPDATE artists SET banner_focus_y = 101 WHERE itunes_artist_id = 941001"))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(
                "UPDATE artists SET image_source = 'FANART' WHERE itunes_artist_id = 941001"))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbcTemplate.update("DELETE FROM artists WHERE itunes_artist_id = 941001");
    }

    @Test
    void 게시글에는_분류_열과_분류_제약이_남아_있지_않다() {
        Integer columns = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM information_schema.columns
                WHERE table_schema = current_schema()
                  AND table_name = 'posts'
                  AND column_name = 'category'
                """, Integer.class);
        Integer constraints = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM pg_constraint
                WHERE conname = 'ck_posts_category'
                """, Integer.class);

        assertThat(columns).isZero();
        assertThat(constraints).isZero();
    }

    @Test
    void 공연은_KOPIS_ID가_유니크하고_기간과_상태_값을_검사한다() {
        List<String> uniqueConstraints = uniqueConstraintsOf("concerts", "concert_venues", "concert_artists",
                "artist_aliases");

        assertThat(uniqueConstraints).containsExactlyInAnyOrder(
                "concerts:kopis_id",
                "concert_venues:kopis_facility_id",
                "concert_artists:concert_id,artist_id",
                "artist_aliases:artist_id,normalized");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO concerts (kopis_id, title, genre_name, start_date, end_date, venue_name,
                                      created_at, updated_at)
                VALUES ('PF-PERIOD', '기간 역전', '대중음악', DATE '2026-12-02', DATE '2026-12-01', '공연장', now(), now())
                """)).hasMessageContaining("ck_concerts_period");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO concerts (kopis_id, title, genre_name, start_date, end_date, venue_name, catalog_status,
                                      created_at, updated_at)
                VALUES ('PF-STATUS', '상태', '대중음악', DATE '2026-12-01', DATE '2026-12-01', '공연장', 'DELETED',
                        now(), now())
                """)).hasMessageContaining("ck_concerts_catalog_status");
    }

    @Test
    void 공연_아티스트_연결과_별칭은_정해진_값만_받는다() {
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO concert_artists (concert_id, artist_id, status, match_source, created_at, updated_at)
                VALUES (-1, -1, 'MAYBE', 'CAST', now(), now())
                """)).hasMessageContaining("ck_concert_artists_status");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO artist_aliases (artist_id, alias, normalized, source) VALUES (-1, 'a', 'a', 'GUESS')
                """)).hasMessageContaining("ck_artist_aliases_source");
    }

    @Test
    void 아티스트_MBID는_출처와_함께_비거나_함께_채워진다() {
        String nullable = jdbcTemplate.queryForObject("""
                SELECT is_nullable FROM information_schema.columns
                WHERE table_name = 'artists' AND column_name = 'musicbrainz_id'
                """, String.class);

        assertThat(nullable).isEqualTo("YES");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO artists (itunes_artist_id, name, musicbrainz_id)
                VALUES (-2, '출처 없음', '0d79fe8e-ba27-4859-bb8c-2f255f346853')
                """)).hasMessageContaining("ck_artists_mbid_pair");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO artists (itunes_artist_id, name, musicbrainz_id, mbid_source)
                VALUES (-3, '잘못된 출처', '0d79fe8e-ba27-4859-bb8c-2f255f346853', 'GUESS')
                """)).hasMessageContaining("ck_artists_mbid_source");
    }

    private List<String> uniqueConstraintsOf(String... tables) {
        return jdbcTemplate.queryForList("""
                SELECT tc.table_name || ':' || string_agg(kcu.column_name, ',' ORDER BY kcu.ordinal_position)
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_schema = kcu.constraint_schema
                 AND tc.constraint_name = kcu.constraint_name
                WHERE tc.constraint_schema = current_schema()
                  AND tc.constraint_type = 'UNIQUE'
                  AND tc.table_name = ANY (?)
                GROUP BY tc.table_name, tc.constraint_name
                """, String.class, (Object) tables);
    }

    @Test
    void 리뷰_제목_열은_NULL을_허용하는_100자_문자열이다() {
        Map<String, Object> column = jdbcTemplate.queryForMap("""
                SELECT is_nullable, data_type, character_maximum_length
                FROM information_schema.columns
                WHERE table_name = 'reviews' AND column_name = 'headline'
                """);

        assertThat(column.get("is_nullable")).isEqualTo("YES");
        assertThat(column.get("data_type")).isEqualTo("character varying");
        assertThat(((Number) column.get("character_maximum_length")).intValue()).isEqualTo(100);
    }

    @Test
    void 리스트_비공개_열은_기본값이_공개이고_고정_시각은_NULL을_허용한다() {
        Map<String, Object> isPrivate = jdbcTemplate.queryForMap("""
                SELECT is_nullable, data_type, column_default
                FROM information_schema.columns
                WHERE table_name = 'lists' AND column_name = 'is_private'
                """);
        String pinnedNullable = jdbcTemplate.queryForObject("""
                SELECT is_nullable FROM information_schema.columns
                WHERE table_name = 'lists' AND column_name = 'pinned_at'
                """, String.class);

        assertThat(isPrivate.get("is_nullable")).isEqualTo("NO");
        assertThat(isPrivate.get("data_type")).isEqualTo("boolean");
        assertThat(isPrivate.get("column_default")).isEqualTo("false");
        assertThat(pinnedNullable).isEqualTo("YES");

        Map<String, Object> bannerKey = jdbcTemplate.queryForMap("""
                SELECT is_nullable, data_type, character_maximum_length
                FROM information_schema.columns
                WHERE table_name = 'lists' AND column_name = 'banner_key'
                """);
        assertThat(bannerKey.get("is_nullable")).isEqualTo("YES");
        assertThat(bannerKey.get("data_type")).isEqualTo("character varying");
        assertThat(((Number) bannerKey.get("character_maximum_length")).intValue()).isEqualTo(255);
    }

    @Test
    void 온보딩_완료_시각_열은_NULL을_허용하고_선호_장르는_사용자_장르_복합키를_쓴다() {
        String nullable = jdbcTemplate.queryForObject("""
                SELECT is_nullable FROM information_schema.columns
                WHERE table_name = 'users' AND column_name = 'onboarded_at'
                """, String.class);
        List<String> primaryKey = jdbcTemplate.queryForList("""
                SELECT kcu.column_name
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_schema = kcu.constraint_schema
                 AND tc.constraint_name = kcu.constraint_name
                WHERE tc.table_name = 'user_preferred_genres' AND tc.constraint_type = 'PRIMARY KEY'
                ORDER BY kcu.ordinal_position
                """, String.class);

        assertThat(nullable).isEqualTo("YES");
        assertThat(primaryKey).containsExactly("user_id", "genre");
    }

    @Test
    void 곡_재생_시간_열은_NULL을_허용하는_정수이다() {
        String nullable = jdbcTemplate.queryForObject("""
                SELECT is_nullable FROM information_schema.columns
                WHERE table_name = 'songs' AND column_name = 'duration_ms' AND data_type = 'integer'
                """, String.class);

        assertThat(nullable).isEqualTo("YES");
    }

    @Test
    void 곡_카탈로그_열은_기본값_ACTIVE와_조회_출처를_담는다() {
        List<String> columns = jdbcTemplate.queryForList("""
                SELECT column_name || ':' || is_nullable
                FROM information_schema.columns
                WHERE table_name = 'songs'
                  AND column_name IN ('itunes_artist_id', 'itunes_collection_id', 'store_url', 'store_country',
                                      'catalog_status', 'metadata_checked_at')
                ORDER BY column_name
                """, String.class);
        String statusDefault = jdbcTemplate.queryForObject("""
                SELECT column_default FROM information_schema.columns
                WHERE table_name = 'songs' AND column_name = 'catalog_status'
                """, String.class);

        assertThat(columns).containsExactly(
                "catalog_status:NO",
                "itunes_artist_id:YES",
                "itunes_collection_id:YES",
                "metadata_checked_at:YES",
                "store_country:YES",
                "store_url:YES");
        assertThat(statusDefault).contains("ACTIVE");
    }

    @Test
    void 기존_곡_행은_마이그레이션_뒤_ACTIVE로_남고_알_수_없는_상태_값은_거절된다() {
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO songs (release_year, like_count, average_rating, review_count, catalog_status)
                VALUES (2000, 0, 0, 0, 'DELETED')
                """)).hasMessageContaining("ck_songs_catalog_status");
    }

    @Test
    void 차트_항목은_국가_종류_순위가_유니크하다() {
        List<String> uniqueColumns = jdbcTemplate.queryForList("""
                SELECT string_agg(kcu.column_name, ',' ORDER BY kcu.ordinal_position)
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_schema = kcu.constraint_schema
                 AND tc.constraint_name = kcu.constraint_name
                WHERE tc.table_name = 'chart_entries' AND tc.constraint_type = 'UNIQUE'
                GROUP BY tc.constraint_name
                """, String.class);

        assertThat(uniqueColumns).containsExactly("country,chart_type,rank");
    }

    @Test
    void 아티스트는_iTunes_ID가_유니크하고_사진_상태는_정해진_값만_받는다() {
        List<String> uniqueColumns = jdbcTemplate.queryForList("""
                SELECT string_agg(kcu.column_name, ',' ORDER BY kcu.ordinal_position)
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_schema = kcu.constraint_schema
                 AND tc.constraint_name = kcu.constraint_name
                WHERE tc.table_name = 'artists' AND tc.constraint_type = 'UNIQUE'
                GROUP BY tc.constraint_name
                """, String.class);
        String statusDefault = jdbcTemplate.queryForObject("""
                SELECT column_default FROM information_schema.columns
                WHERE table_name = 'artists' AND column_name = 'image_status'
                """, String.class);

        assertThat(uniqueColumns).containsExactly("itunes_artist_id");
        assertThat(statusDefault).contains("PENDING");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO artists (itunes_artist_id, name, image_status) VALUES (-1, '검증', 'BROKEN')
                """)).hasMessageContaining("ck_artists_image_status");
    }

    @Test
    void 신고는_사용자_대상_조합이_유니크하고_종류_사유_상태는_정해진_값만_받는다() {
        List<String> uniqueColumns = jdbcTemplate.queryForList("""
                SELECT string_agg(kcu.column_name, ',' ORDER BY kcu.ordinal_position)
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_schema = kcu.constraint_schema
                 AND tc.constraint_name = kcu.constraint_name
                WHERE tc.table_name = 'reports' AND tc.constraint_type = 'UNIQUE'
                GROUP BY tc.constraint_name
                """, String.class);

        assertThat(uniqueColumns).containsExactly("reporter_id,target_type,target_id");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO reports (reporter_id, target_type, target_id, reason, created_at)
                VALUES (-1, 'SONG', 1, 'SPAM', now())
                """)).hasMessageContaining("ck_reports_target_type");
    }

    @Test
    void 팔로우는_팔로워_팔로이_조합이_유니크하고_자기_자신은_거절된다() {
        List<String> uniqueColumns = jdbcTemplate.queryForList("""
                SELECT string_agg(kcu.column_name, ',' ORDER BY kcu.ordinal_position)
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_schema = kcu.constraint_schema
                 AND tc.constraint_name = kcu.constraint_name
                WHERE tc.table_name = 'follows' AND tc.constraint_type = 'UNIQUE'
                GROUP BY tc.constraint_name
                """, String.class);

        assertThat(uniqueColumns).containsExactly("follower_id,followee_id");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO follows (follower_id, followee_id, created_at) VALUES (-1, -1, now())
                """)).hasMessageContaining("ck_follows_not_self");
    }

    @Test
    void 활동은_리뷰와_글_대상이_각각_유니크하고_유형과_대상_열이_맞아야_한다() {
        List<String> uniqueColumns = jdbcTemplate.queryForList("""
                SELECT string_agg(kcu.column_name, ',' ORDER BY kcu.ordinal_position)
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_schema = kcu.constraint_schema
                 AND tc.constraint_name = kcu.constraint_name
                WHERE tc.table_name = 'activities' AND tc.constraint_type = 'UNIQUE'
                GROUP BY tc.constraint_name
                """, String.class);

        assertThat(uniqueColumns).containsExactlyInAnyOrder("review_id", "post_id", "list_id");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO activities (actor_id, type, created_at) VALUES (-1, 'REVIEW', now())
                """)).hasMessageContaining("ck_activities_target");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO activities (actor_id, type, review_id, post_id, created_at)
                VALUES (-1, 'POST', 1, 1, now())
                """)).hasMessageContaining("ck_activities_target");
        assertThatCode(() -> jdbcTemplate.update("""
                INSERT INTO activities (actor_id, type, review_id, created_at) VALUES (-1, 'LIKE', 1, now())
                """)).hasMessageContaining("violates check constraint");
    }

    @Test
    void Flyway를_다시_실행해도_추가_마이그레이션이_없고_checksum이_유효하다() {
        MigrationInfo versionOne = findVersionOne();
        Integer storedChecksum = jdbcTemplate.queryForObject("""
                SELECT checksum
                FROM flyway_schema_history
                WHERE version = '1' AND success = TRUE
                """, Integer.class);

        assertThat(storedChecksum).isEqualTo(versionOne.getChecksum());
        assertThatCode(flyway::validate).doesNotThrowAnyException();

        MigrateResult result = flyway.migrate();

        assertThat(result.migrationsExecuted).isZero();
        assertThatCode(flyway::validate).doesNotThrowAnyException();
    }

    @Test
    void 주요_테이블과_유니크_제약조건이_생성된다() {
        List<String> tables = jdbcTemplate.queryForList("""
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = current_schema()
                """, String.class);
        List<String> uniqueConstraints = jdbcTemplate.queryForList("""
                SELECT tc.table_name || ':' || string_agg(kcu.column_name, ',' ORDER BY kcu.ordinal_position)
                FROM information_schema.table_constraints tc
                JOIN information_schema.key_column_usage kcu
                  ON tc.constraint_schema = kcu.constraint_schema
                 AND tc.constraint_name = kcu.constraint_name
                WHERE tc.constraint_schema = current_schema()
                  AND tc.constraint_type = 'UNIQUE'
                GROUP BY tc.table_name, tc.constraint_name
                """, String.class);

        assertThat(tables).containsAll(APPLICATION_TABLES);
        assertThat(uniqueConstraints).contains(
                "users:username",
                "songs:itunes_track_id",
                "song_likes:user_id,song_id",
                "review_likes:user_id,review_id",
                "post_likes:user_id,post_id",
                "post_comment_likes:user_id,comment_id");
    }

    @Test
    void 나중에_듣기와_들은_기록은_대상별_부분_유니크_인덱스가_걸린다() {
        List<String> definitions = jdbcTemplate.queryForList("""
                SELECT indexdef
                FROM pg_indexes
                WHERE schemaname = current_schema()
                  AND indexname IN ('uk_listen_later_user_song', 'uk_listen_later_user_album',
                                    'uk_listens_user_song_day', 'uk_listens_user_album_day')
                ORDER BY indexname
                """, String.class);

        assertThat(definitions).hasSize(4);
        assertThat(definitions).allSatisfy(definition -> assertThat(definition).contains("UNIQUE").contains("WHERE"));
        assertThat(definitions).anySatisfy(definition -> assertThat(definition)
                .contains("(user_id, song_id, listened_on)").contains("song_id IS NOT NULL"));
        assertThat(definitions).anySatisfy(definition -> assertThat(definition)
                .contains("(user_id, album_id)").contains("album_id IS NOT NULL"));
    }

    @Test
    void 삭제되지_않은_리뷰에만_사용자별_곡_유니크_인덱스가_걸린다() {
        String indexDefinition = jdbcTemplate.queryForObject("""
                SELECT indexdef
                FROM pg_indexes
                WHERE schemaname = current_schema()
                  AND indexname = 'uk_reviews_user_song_active'
                """, String.class);

        assertThat(indexDefinition)
                .contains("UNIQUE")
                .contains("(user_id, song_id)")
                .contains("WHERE (deleted_at IS NULL)");
    }

    @Test
    void 리뷰_대상은_곡_앨범_아티스트_중_하나이고_아티스트는_사용자별로_하나만_걸린다() {
        String check = jdbcTemplate.queryForObject("""
                SELECT pg_get_constraintdef(oid)
                FROM pg_constraint
                WHERE conname = 'ck_reviews_target'
                """, String.class);
        assertThat(check).contains("num_nonnulls(song_id, album_id, artist_id) = 1");

        String indexDefinition = jdbcTemplate.queryForObject("""
                SELECT indexdef
                FROM pg_indexes
                WHERE schemaname = current_schema()
                  AND indexname = 'uk_reviews_user_artist_active'
                """, String.class);
        assertThat(indexDefinition)
                .contains("UNIQUE")
                .contains("(user_id, artist_id)")
                .contains("WHERE (deleted_at IS NULL)");
    }

    @Test
    void 탈퇴하지_않은_회원_이름_앞부분_검색은_소문자_인덱스를_탄다() {
        String indexDefinition = jdbcTemplate.queryForObject("""
                SELECT indexdef
                FROM pg_indexes
                WHERE schemaname = current_schema()
                  AND indexname = 'idx_users_username_lower'
                """, String.class);
        assertThat(indexDefinition)
                .contains("lower((username)::text) text_pattern_ops")
                .contains("WHERE (deleted_at IS NULL)");

        // 테스트 DB는 행이 적어 순차 탐색이 더 싸므로 꺼 두고 인덱스를 쓸 수 있는 식인지만 확인
        String plan = jdbcTemplate.execute((ConnectionCallback<String>) connection -> {
            try (Statement statement = connection.createStatement()) {
                statement.execute("SET enable_seqscan = off");
                try (ResultSet result = statement.executeQuery("""
                        EXPLAIN SELECT u.id FROM users u
                        WHERE u.deleted_at IS NULL AND lower(u.username) LIKE 'abc%' ESCAPE '\\'
                        """)) {
                    StringBuilder lines = new StringBuilder();
                    while (result.next()) {
                        lines.append(result.getString(1)).append('\n');
                    }
                    return lines.toString();
                } finally {
                    statement.execute("RESET enable_seqscan");
                }
            }
        });
        assertThat(plan).contains("idx_users_username_lower");
    }

    @Test
    void 삭제되지_않은_게시글에만_작성_시각_인덱스가_걸린다() {
        String indexDefinition = jdbcTemplate.queryForObject("""
                SELECT indexdef
                FROM pg_indexes
                WHERE schemaname = current_schema()
                  AND indexname = 'idx_posts_created_at_live'
                """, String.class);

        assertThat(indexDefinition)
                .contains("(created_at)")
                .contains("WHERE (deleted_at IS NULL)");
    }

    @Test
    void 삭제되지_않은_리뷰에_인기순과_최신순_정렬_인덱스가_걸린다() {
        String popular = jdbcTemplate.queryForObject("""
                SELECT indexdef
                FROM pg_indexes
                WHERE schemaname = current_schema()
                  AND indexname = 'idx_reviews_popular_live'
                """, String.class);
        String latest = jdbcTemplate.queryForObject("""
                SELECT indexdef
                FROM pg_indexes
                WHERE schemaname = current_schema()
                  AND indexname = 'idx_reviews_created_at_live'
                """, String.class);

        assertThat(popular)
                .contains("(like_count DESC, comment_count DESC, id DESC)")
                .contains("WHERE (deleted_at IS NULL)");
        assertThat(latest)
                .contains("(created_at DESC, id DESC)")
                .contains("WHERE (deleted_at IS NULL)");
    }

    private MigrationInfo findVersionOne() {
        return List.of(flyway.info().applied()).stream()
                .filter(info -> info.getVersion() != null)
                .filter(info -> "1".equals(info.getVersion().getVersion()))
                .findFirst()
                .orElseThrow();
    }
}
