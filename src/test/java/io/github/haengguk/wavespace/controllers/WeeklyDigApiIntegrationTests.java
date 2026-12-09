package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.WeeklyDigResponseDto;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import io.github.haengguk.wavespace.models.WeeklyDigStatus;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.WeeklyDigService;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 주간 디깅 묶음 생성을 실제 PostgreSQL에서 확인. 차트·장르 인기곡은 모든 사용자 공통이라 테스트마다 비움
@PostgreSqlIntegrationTest
class WeeklyDigApiIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 480);

    // 생성은 DB만 써야 하므로 iTunes 호출이 없었는지 확인하는 용도
    @MockitoBean
    private ItunesClient itunesClient;
    @MockitoBean
    private ArtistDigTrackOnDemandService digOnDemand;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private WeeklyDigService weeklyDigService;
    @Autowired
    private Clock clock;

    private final List<Long> createdUsers = new ArrayList<>();
    private final AtomicInteger chartRank = new AtomicInteger();

    @BeforeEach
    void setUp() {
        reset(itunesClient, digOnDemand);
        jdbc.update("DELETE FROM chart_entries");
        jdbc.update("DELETE FROM genre_top_tracks");
    }

    // 곡·사용자를 지우는 다른 통합 테스트가 이 묶음 때문에 막히지 않도록 정리
    @AfterEach
    void tearDown() {
        for (Long userId : createdUsers) {
            jdbc.update("DELETE FROM weekly_digs WHERE user_id = ?", userId);
        }
    }

    @Test
    void 묶음을_만들면_고른_곡과_고를_당시의_근거를_저장하고_같은_주에_다시_요청해도_하나만_둔다() throws Exception {
        User me = user("weekly-me");
        User friend = user("weekly-friend");
        User curator = user("weekly-curator");
        long seedItunes = IDS.incrementAndGet();
        long seedArtist = artist(seedItunes, "시드 가수");
        long rated = song(seedItunes, "평가한 곡");
        review(me, rated, 9, now().minusDays(3));
        long similarItunes = IDS.incrementAndGet();
        long similarArtist = artist(similarItunes, "비슷한 가수");
        link(seedArtist, similarArtist);
        long similarSong = song(similarItunes, "비슷한 곡");
        digTrack(similarArtist, similarSong, 1);
        long knownSong = song(seedItunes, "시드의 다른 곡");
        digTrack(seedArtist, knownSong, 1);
        follow(me, friend);
        long friendSong = song(IDS.incrementAndGet(), "친구가 이번 주에 평가한 곡");
        review(friend, friendSong, 8, now().minusDays(2));
        long list = list(curator, "새벽 산책");
        listItem(list, rated, 1);
        long listSong = song(IDS.incrementAndGet(), "리스트에 함께 담긴 곡");
        listItem(list, listSong, 2);
        jdbc.update("INSERT INTO user_preferred_genres (user_id, genre) VALUES (?, 'JAZZ')", me.getId());
        List<Long> genreSongs = new ArrayList<>();
        for (int i = 1; i <= 3; i++) {
            long genreSong = song(IDS.incrementAndGet(), "재즈 인기곡 " + i);
            genreTop("JAZZ", genreSong, i);
            genreSongs.add(genreSong);
        }

        JsonNode body = create(me);

        assertThat(body.get("status").asText()).isEqualTo("READY");
        assertThat(body.get("reason").isNull()).isTrue();
        assertThat(body.get("weekStart").asText()).isEqualTo(weeklyDigService.currentWeekStart().toString());
        assertThat(body.get("total").asInt()).isEqualTo(7);
        assertThat(jdbc.queryForObject("SELECT created_by FROM weekly_digs WHERE user_id = ?", String.class,
                me.getId())).isEqualTo("OPEN");
        Map<Long, Map<String, Object>> items = itemsBySong(me);
        assertThat(items).containsOnlyKeys(similarSong, knownSong, friendSong, listSong, genreSongs.get(0),
                genreSongs.get(1), genreSongs.get(2));
        assertThat(items.values()).extracting(item -> ((Number) item.get("position")).intValue())
                .containsExactlyInAnyOrder(1, 2, 3, 4, 5, 6, 7);
        assertReason(items.get(similarSong), "SIMILAR_ARTIST", seedArtist, "RATING", 9, null, null, null, null);
        assertReason(items.get(knownSong), "KNOWN_ARTIST", seedArtist, "RATING", 9, null, null, null, null);
        assertReason(items.get(friendSong), "FRIEND_RATING", null, null, 8, friend.getId(), 1, null, null);
        assertReason(items.get(listSong), "LIST_NEIGHBOR", null, null, null, null, null, list, null);
        for (long genreSong : genreSongs) {
            assertReason(items.get(genreSong), "GENRE_TOP", null, null, null, null, null, null, "JAZZ");
        }

        List<Long> firstOrder = orderedSongs(me);
        JsonNode again = create(me);

        assertThat(again.get("status").asText()).isEqualTo("READY");
        assertThat(again.get("total").asInt()).isEqualTo(7);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM weekly_digs WHERE user_id = ?", Integer.class,
                me.getId())).isEqualTo(1);
        assertThat(orderedSongs(me)).isEqualTo(firstOrder);
        verifyNoInteractions(itunesClient, digOnDemand);
    }

    @Test
    void 고른_곡이_5곡보다_적으면_묶음을_만들지_않는다() throws Exception {
        User me = user("weekly-few");
        for (int i = 0; i < 4; i++) {
            chartSong("차트 곡 " + i);
        }

        JsonNode none = create(me);

        assertThat(none.get("status").asText()).isEqualTo("NONE");
        assertThat(none.get("reason").asText()).isEqualTo("NOT_ENOUGH");
        assertThat(none.get("weekStart").isNull()).isTrue();
        assertThat(none.get("total").isNull()).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM weekly_digs WHERE user_id = ?", Integer.class,
                me.getId())).isZero();

        chartSong("다섯 번째 차트 곡");
        JsonNode ready = create(me);

        assertThat(ready.get("status").asText()).isEqualTo("READY");
        assertThat(ready.get("total").asInt()).isEqualTo(5);
    }

    @Test
    void 최근_4주_묶음에_있던_곡은_새_묶음에_넣지_않는다() throws Exception {
        User me = user("weekly-recent");
        LocalDate thisWeek = weeklyDigService.currentWeekStart();
        long lastWeekSong = chartSong("지난주 곡");
        long fourWeeksAgoSong = chartSong("4주 전 곡");
        long fiveWeeksAgoSong = chartSong("5주 전 곡");
        long reviewedSong = chartSong("이미 평가한 곡");
        review(me, reviewedSong, 6, now().minusDays(1));
        List<Long> fresh = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            fresh.add(chartSong("새 차트 곡 " + i));
        }
        pastDig(me, thisWeek.minusWeeks(1), lastWeekSong);
        pastDig(me, thisWeek.minusWeeks(4), fourWeeksAgoSong);
        pastDig(me, thisWeek.minusWeeks(5), fiveWeeksAgoSong);

        JsonNode body = create(me);

        assertThat(body.get("total").asInt()).isEqualTo(5);
        List<Long> expected = new ArrayList<>(fresh);
        expected.add(fiveWeeksAgoSong);
        assertThat(itemsBySong(me, thisWeek).keySet()).containsExactlyInAnyOrderElementsOf(expected);
    }

    @Test
    void 이번_주_친구_평가는_지난_7일_안의_평가를_가장_최근_것부터_먼저_넣는다() throws Exception {
        User me = user("weekly-friends");
        User friend = user("weekly-friend");
        follow(me, friend);
        List<Long> recent = new ArrayList<>();
        for (int i = 0; i < 17; i++) {
            long songId = song(IDS.incrementAndGet(), "이번 주 친구 곡 " + i);
            review(friend, songId, 8, now().minusHours(5L * i + 1));
            recent.add(songId);
        }
        long older = song(IDS.incrementAndGet(), "20일 전 친구 곡");
        review(friend, older, 10, now().minusDays(20));

        JsonNode body = create(me);

        assertThat(body.get("total").asInt()).isEqualTo(15);
        Map<Long, Map<String, Object>> items = itemsBySong(me);
        assertThat(items.keySet()).containsExactlyInAnyOrderElementsOf(recent.subList(0, 15));
        assertThat(items.values()).allMatch(item -> "FRIEND_RATING".equals(item.get("source")));
    }

    @Test
    void 같은_주에_다시_만들면_같은_곡이_같은_순서로_들어간다() throws Exception {
        User me = user("weekly-again");
        for (int i = 0; i < 30; i++) {
            chartSong("차트 곡 " + i);
        }

        create(me);
        List<Long> first = orderedSongs(me);
        jdbc.update("DELETE FROM weekly_digs WHERE user_id = ?", me.getId());
        create(me);

        assertThat(first).hasSize(15);
        assertThat(orderedSongs(me)).isEqualTo(first);
    }

    @Test
    void 동시에_여러_번_만들어도_묶음은_하나만_남는다() throws Exception {
        User me = user("weekly-race");
        for (int i = 0; i < 10; i++) {
            chartSong("차트 곡 " + i);
        }

        List<WeeklyDigResponseDto> responses = runTogether(6,
                () -> weeklyDigService.ensureCurrent(me.getId(), WeeklyDigCreatedBy.OPEN));

        assertThat(responses).hasSize(6).allMatch(response -> response.status() == WeeklyDigStatus.READY
                && response.total() == 10);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM weekly_digs WHERE user_id = ?", Integer.class,
                me.getId())).isEqualTo(1);
        assertThat(orderedSongs(me)).hasSize(10);
    }

    private JsonNode create(User user) throws Exception {
        String body = mockMvc.perform(post("/api/dig/weekly")
                        .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }

    private Map<Long, Map<String, Object>> itemsBySong(User user) {
        return itemsBySong(user, weeklyDigService.currentWeekStart());
    }

    private Map<Long, Map<String, Object>> itemsBySong(User user, LocalDate weekStart) {
        Map<Long, Map<String, Object>> items = new HashMap<>();
        jdbc.queryForList("""
                SELECT item.* FROM weekly_dig_items item
                JOIN weekly_digs dig ON dig.id = item.weekly_dig_id
                WHERE dig.user_id = ? AND dig.week_start = ?
                """, user.getId(), Date.valueOf(weekStart))
                .forEach(row -> items.put(((Number) row.get("song_id")).longValue(), row));
        return items;
    }

    private List<Long> orderedSongs(User user) {
        return jdbc.queryForList("""
                SELECT item.song_id FROM weekly_dig_items item
                JOIN weekly_digs dig ON dig.id = item.weekly_dig_id
                WHERE dig.user_id = ? AND dig.week_start = ?
                ORDER BY item.position
                """, Long.class, user.getId(), Date.valueOf(weeklyDigService.currentWeekStart()));
    }

    private static void assertReason(Map<String, Object> item, String source, Long seedArtistId, String seedKind,
            Integer ratingHalf, Long viaUserId, Integer viaUserCount, Long viaListId, String genre) {
        assertThat(item.get("source")).isEqualTo(source);
        assertThat(longOrNull(item.get("seed_artist_id"))).isEqualTo(seedArtistId);
        assertThat(item.get("seed_kind")).isEqualTo(seedKind);
        assertThat(intOrNull(item.get("rating_half"))).isEqualTo(ratingHalf);
        assertThat(longOrNull(item.get("via_user_id"))).isEqualTo(viaUserId);
        assertThat(intOrNull(item.get("via_user_count"))).isEqualTo(viaUserCount);
        assertThat(longOrNull(item.get("via_list_id"))).isEqualTo(viaListId);
        assertThat(item.get("genre")).isEqualTo(genre);
    }

    private static Long longOrNull(Object value) {
        return value == null ? null : ((Number) value).longValue();
    }

    private static Integer intOrNull(Object value) {
        return value == null ? null : ((Number) value).intValue();
    }

    private <T> List<T> runTogether(int count, Callable<T> task) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(count);
        CountDownLatch ready = new CountDownLatch(count);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<T>> futures = new ArrayList<>();
            for (int i = 0; i < count; i++) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    start.await();
                    return task.call();
                }));
            }
            ready.await(5, TimeUnit.SECONDS);
            start.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> future : futures) {
                results.add(future.get(30, TimeUnit.SECONDS));
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    private User user(String prefix) {
        User user = userRepository.save(new User(prefix + "-" + IDS.incrementAndGet(), "encoded"));
        createdUsers.add(user.getId());
        return user;
    }

    private long artist(long itunesArtistId, String name) {
        return jdbc.queryForObject("INSERT INTO artists (itunes_artist_id, name) VALUES (?, ?) RETURNING id",
                Long.class, itunesArtistId, name);
    }

    private long song(long itunesArtistId, String title) {
        return jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count, genre)
                VALUES (?, ?, ?, ?, 2020, 0, 0, 0, 'Alternative') RETURNING id
                """, Long.class, IDS.incrementAndGet(), title, "가수 " + itunesArtistId, itunesArtistId);
    }

    private long chartSong(String title) {
        long id = song(IDS.incrementAndGet(), title);
        jdbc.update("""
                INSERT INTO chart_entries (country, chart_type, rank, song_id, fetched_at)
                VALUES ('KR', 'SONGS', ?, ?, LOCALTIMESTAMP)
                """, chartRank.incrementAndGet(), id);
        return id;
    }

    private void digTrack(long artistId, long songId, int position) {
        jdbc.update("INSERT INTO artist_dig_tracks (artist_id, song_id, position) VALUES (?, ?, ?)", artistId, songId,
                position);
    }

    private void link(long seedArtistId, long similarArtistId) {
        jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score, similar_artist_id)
                VALUES (?, 1, ?, '비슷한 가수', 50, ?)
                """, seedArtistId, "mbid-" + similarArtistId, similarArtistId);
    }

    private void review(User user, long songId, int ratingHalf, LocalDateTime createdAt) {
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) VALUES (?, ?, ?, ?, 0)",
                user.getId(), songId, ratingHalf, Timestamp.valueOf(createdAt));
    }

    private void follow(User follower, User followee) {
        jdbc.update("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)",
                follower.getId(), followee.getId());
    }

    private long list(User owner, String title) {
        return jdbc.queryForObject("""
                INSERT INTO lists (user_id, title, is_private, created_at, updated_at)
                VALUES (?, ?, FALSE, LOCALTIMESTAMP, LOCALTIMESTAMP) RETURNING id
                """, Long.class, owner.getId(), title);
    }

    private void listItem(long listId, long songId, int position) {
        jdbc.update("INSERT INTO list_items (list_id, position, song_id, created_at) VALUES (?, ?, ?, LOCALTIMESTAMP)",
                listId, position, songId);
    }

    private void genreTop(String genre, long songId, int position) {
        jdbc.update("""
                INSERT INTO genre_top_tracks (genre, position, song_id, fetched_at)
                VALUES (?, ?, ?, LOCALTIMESTAMP)
                """, genre, position, songId);
    }

    private void pastDig(User user, LocalDate weekStart, long songId) {
        long digId = jdbc.queryForObject("""
                INSERT INTO weekly_digs (user_id, week_start, created_by, created_at)
                VALUES (?, ?, 'BATCH', LOCALTIMESTAMP) RETURNING id
                """, Long.class, user.getId(), Date.valueOf(weekStart));
        jdbc.update("INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source) VALUES (?, 1, ?, 'CHART')",
                digId, songId);
    }
}
