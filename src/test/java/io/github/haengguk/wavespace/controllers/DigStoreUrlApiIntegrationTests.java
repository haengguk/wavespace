package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.User;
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
import org.springframework.cache.CacheManager;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.sql.Date;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 디깅 곡을 담는 세 응답(세션 카드, 주간 디깅, 디깅한 곡)의 스토어 주소 확인. iTunes 미리듣기 조회만 가짜.
// 차트는 모든 사용자 공통이라 테스트마다 비움
@PostgreSqlIntegrationTest
class DigStoreUrlApiIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 640);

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
    private CacheManager cacheManager;

    private final List<Long> createdUsers = new ArrayList<>();

    @BeforeEach
    void setUp() {
        reset(itunesClient, digOnDemand);
        cacheManager.getCache(CacheConfig.ITUNES_PREVIEW).clear();
        jdbc.update("DELETE FROM chart_entries");
        jdbc.update("DELETE FROM genre_top_tracks");
        when(itunesClient.lookupMany(anyList(), any())).thenAnswer(invocation -> {
            List<Long> ids = invocation.getArgument(0);
            return ids.stream().map(DigStoreUrlApiIntegrationTests::previewOf).toList();
        });
    }

    // 곡·사용자를 지우는 다른 통합 테스트가 이 묶음 때문에 막히지 않도록 정리
    @AfterEach
    void tearDown() {
        createdUsers.forEach(userId -> jdbc.update("DELETE FROM weekly_digs WHERE user_id = ?", userId));
    }

    @Test
    void 세션_카드는_곡의_스토어_주소를_담고_주소를_모르는_곡은_비운다() throws Exception {
        User me = user();
        long known = song(CatalogStatus.ACTIVE, true);
        long unknown = song(CatalogStatus.ACTIVE, false);
        chart(known, 1);
        chart(unknown, 2);

        Map<Long, JsonNode> songs = songsByTrackId(getJson("/api/dig/session", me).get("cards"));

        assertThat(songs).containsOnlyKeys(known, unknown);
        assertStoreUrl(songs.get(known), storeUrl(known));
        assertStoreUrl(songs.get(unknown), null);
    }

    @Test
    void 주간_디깅은_카드와_곡_목록에_스토어_주소를_담고_내려간_곡은_비운다() throws Exception {
        User me = user();
        long active = song(CatalogStatus.ACTIVE, true);
        long unavailable = song(CatalogStatus.UNAVAILABLE, true);
        long removed = song(CatalogStatus.REMOVED, true);
        weeklyDig(me, active, unavailable, removed);

        JsonNode body = getJson("/api/dig/weekly/current", me);

        Map<Long, JsonNode> cards = songsByTrackId(body.get("cards"));
        assertThat(cards).containsOnlyKeys(active);
        assertStoreUrl(cards.get(active), storeUrl(active));
        Map<Long, JsonNode> items = songsByTrackId(body.get("items"));
        assertThat(items).containsOnlyKeys(active, unavailable, removed);
        assertStoreUrl(items.get(active), storeUrl(active));
        assertStoreUrl(items.get(unavailable), null);
        assertStoreUrl(items.get(removed), null);
    }

    @Test
    void 디깅한_곡은_스토어_주소를_담고_내려간_곡은_비운다() throws Exception {
        User me = user();
        long active = song(CatalogStatus.ACTIVE, true);
        long unavailable = song(CatalogStatus.UNAVAILABLE, true);
        long removed = song(CatalogStatus.REMOVED, true);
        for (long trackId : List.of(active, unavailable, removed)) {
            jdbc.update("""
                    INSERT INTO dig_feedback (user_id, song_id, action, created_at, updated_at)
                    VALUES (?, ?, 'SAVE', LOCALTIMESTAMP, LOCALTIMESTAMP)
                    """, me.getId(), songId(trackId));
        }

        Map<Long, JsonNode> songs = songsByTrackId(getJson("/api/dig/saved", me).get("content"));

        assertThat(songs).containsOnlyKeys(active, unavailable, removed);
        assertStoreUrl(songs.get(active), storeUrl(active));
        assertStoreUrl(songs.get(unavailable), null);
        assertStoreUrl(songs.get(removed), null);
    }

    private static ItunesResultDto previewOf(Long trackId) {
        ItunesResultDto track = new ItunesResultDto();
        track.setWrapperType("track");
        track.setKind("song");
        track.setTrackId(trackId);
        track.setTrackName("곡 " + trackId);
        track.setArtistName("가수");
        track.setPreviewUrl("https://audio-ssl.itunes.apple.com/test/" + trackId + ".m4a");
        return track;
    }

    private JsonNode getJson(String path, User user) throws Exception {
        String body = mockMvc.perform(get(path)
                        .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }

    private static Map<Long, JsonNode> songsByTrackId(JsonNode rows) {
        Map<Long, JsonNode> songs = new HashMap<>();
        rows.forEach(row -> songs.put(row.at("/song/itunesTrackId").asLong(), row.get("song")));
        return songs;
    }

    // 값이 없을 때도 항목 자체는 응답에 있어야 함
    private static void assertStoreUrl(JsonNode song, String expected) {
        assertThat(song.has("storeUrl")).isTrue();
        assertThat(song.get("storeUrl").textValue()).isEqualTo(expected);
    }

    private static String storeUrl(long trackId) {
        return "https://music.apple.com/us/song/" + trackId;
    }

    private User user() {
        User user = userRepository.save(new User("dig-store-" + IDS.incrementAndGet(), "encoded"));
        createdUsers.add(user.getId());
        return user;
    }

    // 아티스트가 모두 달라 한 판에 함께 나올 수 있는 곡. iTunes 곡 ID를 돌려줌
    private long song(CatalogStatus status, boolean withStoreUrl) {
        long trackId = IDS.incrementAndGet();
        long itunesArtistId = IDS.incrementAndGet();
        jdbc.update("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count, genre, store_url, catalog_status)
                VALUES (?, ?, ?, ?, 2020, 0, 0, 0, 'Alternative', ?, ?)
                """, trackId, "곡 " + trackId, "가수 " + itunesArtistId, itunesArtistId,
                withStoreUrl ? storeUrl(trackId) : null, status.name());
        return trackId;
    }

    private Long songId(long trackId) {
        return jdbc.queryForObject("SELECT id FROM songs WHERE itunes_track_id = ?", Long.class, trackId);
    }

    private void chart(long trackId, int rank) {
        jdbc.update("""
                INSERT INTO chart_entries (country, chart_type, rank, song_id, fetched_at)
                VALUES ('KR', 'SONGS', ?, ?, LOCALTIMESTAMP)
                """, rank, songId(trackId));
    }

    private void weeklyDig(User user, long... trackIds) {
        Long digId = jdbc.queryForObject("""
                INSERT INTO weekly_digs (user_id, week_start, created_by, created_at)
                VALUES (?, ?, 'BATCH', LOCALTIMESTAMP) RETURNING id
                """, Long.class, user.getId(), Date.valueOf(weeklyDigService.currentWeekStart()));
        for (int i = 0; i < trackIds.length; i++) {
            jdbc.update("""
                    INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source)
                    VALUES (?, ?, ?, 'CHART')
                    """, digId, i + 1, songId(trackIds[i]));
        }
    }
}
