package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.PreviewService;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.web.client.ResourceAccessException;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// iTunes 미리듣기 조회만 가짜로 두고 실제 PostgreSQL에서 후보 소스, 제외 규칙, 예비 카드, 아티스트 시드를 확인.
// 이 클래스만의 컨텍스트라 차트는 테스트마다 비움
@PostgreSqlIntegrationTest
class DigSessionApiIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 300);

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
    private CacheManager cacheManager;
    @Autowired
    private PreviewService previewService;

    private final Set<Long> withoutPreview = new HashSet<>();
    private final AtomicInteger chartRank = new AtomicInteger();

    @BeforeEach
    void setUp() {
        reset(itunesClient, digOnDemand);
        cacheManager.getCache(CacheConfig.ITUNES_PREVIEW).clear();
        jdbc.update("DELETE FROM chart_entries");
        when(itunesClient.lookupMany(anyList(), any())).thenAnswer(invocation -> {
            List<Long> ids = invocation.getArgument(0);
            List<ItunesResultDto> results = new ArrayList<>();
            for (Long id : ids) {
                ItunesResultDto track = new ItunesResultDto();
                track.setWrapperType("track");
                track.setKind("song");
                track.setTrackId(id);
                track.setTrackName("곡 " + id);
                track.setArtistName("가수");
                if (!withoutPreview.contains(id)) {
                    track.setPreviewUrl("https://audio-ssl.itunes.apple.com/test/" + id + ".m4a");
                }
                results.add(track);
            }
            return results;
        });
    }

    @Test
    void 로그인하지_않으면_세션을_조회할_수_없다() throws Exception {
        mockMvc.perform(get("/api/dig/session")).andExpect(status().isUnauthorized());
    }

    @Test
    void 내_취향_세션은_소스마다_실제_근거와_함께_카드를_돌려준다() throws Exception {
        User me = user("dig-me");
        User friend = user("dig-friend");
        User curator = user("dig-curator");
        long seedItunes = IDS.incrementAndGet();
        long seedArtist = artist(seedItunes, "시드 가수");
        long rated = song(seedItunes, "평가한 곡");
        review(me, rated, 9, LocalDateTime.now().minusDays(3));
        long similarItunes = IDS.incrementAndGet();
        long similarArtist = artist(similarItunes, "비슷한 가수");
        link(seedArtist, similarArtist, 1);
        long similarSong = song(similarItunes, "비슷한 곡");
        digTrack(similarArtist, similarSong, 1);
        long otherSeedSong = song(seedItunes, "시드의 다른 곡");
        digTrack(seedArtist, otherSeedSong, 1);
        digTrack(seedArtist, rated, 2);
        follow(me, friend);
        long friendSong = song(IDS.incrementAndGet(), "친구가 높게 평가한 곡");
        review(friend, friendSong, 8, LocalDateTime.now().minusDays(10));
        long list = list(curator, "새벽 산책", false);
        listItem(list, rated, 1);
        long listSong = song(IDS.incrementAndGet(), "리스트에 함께 담긴 곡");
        listItem(list, listSong, 2);
        long chartSong = song(IDS.incrementAndGet(), "차트 곡");
        chart(chartSong);

        JsonNode body = session(me, "");

        assertThat(body.get("status").asText()).isEqualTo("READY");
        Map<Long, JsonNode> cards = cardsByTrackId(body);
        assertThat(cards.keySet()).containsExactlyInAnyOrder(trackIdOf(similarSong), trackIdOf(otherSeedSong),
                trackIdOf(friendSong), trackIdOf(listSong), trackIdOf(chartSong));
        JsonNode similar = cards.get(trackIdOf(similarSong));
        assertThat(similar.get("source").asText()).isEqualTo("SIMILAR_ARTIST");
        assertThat(similar.at("/reason/seedArtist/name").asText()).isEqualTo("시드 가수");
        assertThat(similar.at("/reason/seedKind").asText()).isEqualTo("RATING");
        assertThat(similar.at("/reason/rating").decimalValue()).isEqualByComparingTo("4.5");
        assertThat(similar.get("previewUrl").asText()).endsWith(trackIdOf(similarSong) + ".m4a");
        JsonNode known = cards.get(trackIdOf(otherSeedSong));
        assertThat(known.get("source").asText()).isEqualTo("KNOWN_ARTIST");
        assertThat(known.at("/reason/seedArtist/itunesArtistId").asLong()).isEqualTo(seedItunes);
        JsonNode byFriend = cards.get(trackIdOf(friendSong));
        assertThat(byFriend.get("source").asText()).isEqualTo("FRIEND_RATING");
        assertThat(byFriend.at("/reason/users/0/username").asText()).isEqualTo(friend.getUsername());
        assertThat(byFriend.at("/reason/users/0/rating").decimalValue()).isEqualByComparingTo("4.0");
        assertThat(byFriend.at("/reason/totalUserCount").asInt()).isEqualTo(1);
        JsonNode inList = cards.get(trackIdOf(listSong));
        assertThat(inList.get("source").asText()).isEqualTo("LIST_NEIGHBOR");
        assertThat(inList.at("/reason/list/title").asText()).isEqualTo("새벽 산책");
        assertThat(cards.get(trackIdOf(chartSong)).get("source").asText()).isEqualTo("CHART");
        assertThat(body.get("seedArtist").isNull()).isTrue();
    }

    @Test
    void 디깅에서_담은_곡의_아티스트도_다음_세션의_시드가_된다() throws Exception {
        User me = user("dig-saved-seed");
        long savedItunes = IDS.incrementAndGet();
        long savedArtist = artist(savedItunes, "담은 가수");
        long saved = song(savedItunes, "디깅에서 담은 곡");
        feedback(me, saved, "SAVE", LocalDateTime.now().minusDays(1));
        digTrack(savedArtist, saved, 1);
        long otherSong = song(savedItunes, "담은 가수의 다른 곡");
        digTrack(savedArtist, otherSong, 2);
        long similarItunes = IDS.incrementAndGet();
        long similarArtist = artist(similarItunes, "비슷한 가수");
        link(savedArtist, similarArtist, 1);
        long similarSong = song(similarItunes, "비슷한 곡");
        digTrack(similarArtist, similarSong, 1);

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, ""));

        assertThat(cards).doesNotContainKey(trackIdOf(saved));
        JsonNode similar = cards.get(trackIdOf(similarSong));
        assertThat(similar.get("source").asText()).isEqualTo("SIMILAR_ARTIST");
        assertThat(similar.at("/reason/seedArtist/name").asText()).isEqualTo("담은 가수");
        assertThat(similar.at("/reason/seedKind").asText()).isEqualTo("DIG_SAVE");
        assertThat(similar.at("/reason/rating").isNull()).isTrue();
        JsonNode known = cards.get(trackIdOf(otherSong));
        assertThat(known.get("source").asText()).isEqualTo("KNOWN_ARTIST");
        assertThat(known.at("/reason/seedKind").asText()).isEqualTo("DIG_SAVE");
    }

    @Test
    void 이미_판단한_곡과_그_다른_판본_최근에_넘긴_곡_내린_곡은_빠지고_한_아티스트는_한_곡만_나온다() throws Exception {
        User me = user("dig-exclude");
        User other = user("dig-other");
        long reviewed = song(IDS.incrementAndGet(), "평가한 곡");
        chart(reviewed);
        review(me, reviewed, 4, LocalDateTime.now());
        long otherEdition = songWithArtist(IDS.incrementAndGet(), "평가한 곡 (Single Version)",
                artistNameOf(reviewed));
        chart(otherEdition);
        long saved = chartSong("나중에 듣기에 담은 곡");
        jdbc.update("INSERT INTO listen_later (user_id, song_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)",
                me.getId(), saved);
        long dugIn = chartSong("디깅에서 담은 곡");
        feedback(me, dugIn, "SAVE", LocalDateTime.now().minusDays(200));
        long skippedRecently = chartSong("최근에 넘긴 곡");
        feedback(me, skippedRecently, "SKIP", LocalDateTime.now().minusDays(10));
        long skippedLongAgo = chartSong("오래전에 넘긴 곡");
        feedback(me, skippedLongAgo, "SKIP", LocalDateTime.now().minusDays(100));
        long removed = chartSong("내린 곡");
        jdbc.update("UPDATE songs SET catalog_status = 'UNAVAILABLE' WHERE id = ?", removed);
        long sameArtist = IDS.incrementAndGet();
        long firstOfArtist = song(sameArtist, "같은 가수 1");
        long secondOfArtist = song(sameArtist, "같은 가수 2");
        chart(firstOfArtist);
        chart(secondOfArtist);
        long plain = chartSong("처음 보는 곡");
        long anchor = song(IDS.incrementAndGet(), "아주 좋아한 곡");
        review(me, anchor, 10, LocalDateTime.now());
        long privateList = list(other, "비공개", true);
        listItem(privateList, anchor, 1);
        long hidden = song(IDS.incrementAndGet(), "비공개 리스트 곡");
        listItem(privateList, hidden, 2);
        long mine = list(me, "내 리스트", false);
        listItem(mine, anchor, 1);
        long ownListSong = song(IDS.incrementAndGet(), "내 리스트 곡");
        listItem(mine, ownListSong, 2);

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, ""));

        assertThat(cards.keySet()).contains(trackIdOf(skippedLongAgo), trackIdOf(plain));
        assertThat(cards.keySet()).doesNotContain(trackIdOf(reviewed), trackIdOf(otherEdition), trackIdOf(saved),
                trackIdOf(dugIn), trackIdOf(skippedRecently), trackIdOf(removed), trackIdOf(hidden),
                trackIdOf(ownListSong));
        assertThat(cards.keySet().stream()
                .filter(id -> id == trackIdOf(firstOfArtist) || id == trackIdOf(secondOfArtist))).hasSize(1);
        assertThat(cards).hasSize(3);
    }

    @Test
    void 미리듣기가_없는_곡은_예비_카드로_갈음하고_캐시에_있는_곡은_iTunes를_다시_부르지_않는다() throws Exception {
        User me = user("dig-preview");
        List<Long> songs = new ArrayList<>();
        for (int i = 0; i < 14; i++) {
            songs.add(chartSong("차트 곡 " + i));
        }
        long silentA = trackIdOf(songs.get(0));
        long silentB = trackIdOf(songs.get(1));
        withoutPreview.add(silentA);
        withoutPreview.add(silentB);
        long cachedTrack = trackIdOf(songs.get(2));
        PreviewTrackResponseDto cached = new PreviewTrackResponseDto(cachedTrack, "캐시 곡", "가수", null,
                "https://audio-ssl.itunes.apple.com/test/cached.m4a");
        cacheManager.getCache(CacheConfig.ITUNES_PREVIEW).put("SONG:" + cachedTrack, cached);
        long krSong = songs.get(3);
        jdbc.update("UPDATE songs SET store_country = 'KR' WHERE id = ?", krSong);

        JsonNode body = session(me, "");

        Map<Long, JsonNode> cards = cardsByTrackId(body);
        assertThat(cards).hasSize(12);
        assertThat(cards.keySet()).doesNotContain(silentA, silentB);
        assertThat(cards.get(cachedTrack).get("previewUrl").asText()).endsWith("cached.m4a");
        verify(itunesClient, never()).lookupMany(argThat(ids -> ids.contains(cachedTrack)), any());
        verify(itunesClient).lookupMany(List.of(trackIdOf(krSong)), "KR");
        verify(itunesClient).lookupMany(argThat(ids -> ids.size() == 12 && !ids.contains(trackIdOf(krSong))),
                isNull());

        // 일괄 조회가 채운 캐시를 곡 하나 미리듣기 버튼도 그대로 씀
        long fetched = trackIdOf(songs.get(4));
        assertThat(previewService.songPreview(fetched)).get()
                .extracting(PreviewTrackResponseDto::previewUrl).asString().endsWith(fetched + ".m4a");
        verify(itunesClient, never()).lookup(fetched);
    }

    @Test
    void 미리듣기_조회가_실패하고_캐시도_비어_있으면_503이다() throws Exception {
        User me = user("dig-down");
        chartSong("차트 곡");
        when(itunesClient.lookupMany(anyList(), any())).thenThrow(new ResourceAccessException("down"));

        request(me, "").andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("EXTERNAL_API_UNAVAILABLE"));
    }

    @Test
    void 후보가_하나도_없으면_EMPTY이다() throws Exception {
        JsonNode body = session(user("dig-empty"), "");

        assertThat(body.get("status").asText()).isEqualTo("EMPTY");
        assertThat(body.get("cards")).isEmpty();
    }

    @Test
    void 아티스트_시드_세션은_그_아티스트와_비슷한_아티스트_곡만_내고_시드_자신은_뺀다() throws Exception {
        User me = user("dig-seed");
        long seedItunes = IDS.incrementAndGet();
        long seed = artist(seedItunes, "고른 가수");
        jdbc.update("UPDATE artists SET similar_status = 'FOUND', dig_status = 'FOUND' WHERE id = ?", seed);
        digTrack(seed, song(seedItunes, "고른 가수의 곡"), 1);
        List<Long> similarSongs = new ArrayList<>();
        for (int i = 1; i <= 2; i++) {
            long itunes = IDS.incrementAndGet();
            long similar = artist(itunes, "비슷한 가수 " + i);
            jdbc.update("UPDATE artists SET dig_status = 'FOUND' WHERE id = ?", similar);
            link(seed, similar, i);
            long track = song(itunes, "비슷한 곡 " + i);
            digTrack(similar, track, 1);
            similarSongs.add(trackIdOf(track));
        }
        chartSong("차트 곡");

        JsonNode body = session(me, "?seed=artist:" + seedItunes);

        assertThat(body.get("status").asText()).isEqualTo("READY");
        assertThat(body.at("/seedArtist/name").asText()).isEqualTo("고른 가수");
        Map<Long, JsonNode> cards = cardsByTrackId(body);
        assertThat(cards.keySet()).containsExactlyInAnyOrderElementsOf(similarSongs);
        assertThat(cards.values()).allSatisfy(card -> {
            assertThat(card.get("source").asText()).isEqualTo("SIMILAR_ARTIST");
            assertThat(card.at("/reason/seedKind").asText()).isEqualTo("SEED");
            assertThat(card.at("/reason/seedArtist/itunesArtistId").asLong()).isEqualTo(seedItunes);
        });
        verify(digOnDemand, never()).request(any(), anyString());
    }

    @Test
    void 아티스트_시드의_대표곡을_아직_모으는_중이면_PREPARING이고_즉시_수집을_요청한다() throws Exception {
        User me = user("dig-preparing");
        long seedItunes = IDS.incrementAndGet();
        long seed = artist(seedItunes, "모으는 중인 가수");
        jdbc.update("UPDATE artists SET similar_status = 'FOUND' WHERE id = ?", seed);
        link(seed, artist(IDS.incrementAndGet(), "아직 모르는 가수"), 1);
        long settledItunes = IDS.incrementAndGet();
        long settled = artist(settledItunes, "다 모은 가수");
        jdbc.update("UPDATE artists SET similar_status = 'FOUND', dig_status = 'FOUND' WHERE id = ?", settled);

        JsonNode preparing = session(me, "?seed=artist:" + seedItunes);
        JsonNode empty = session(me, "?seed=artist:" + settledItunes);

        assertThat(preparing.get("status").asText()).isEqualTo("PREPARING");
        verify(digOnDemand).request(seedItunes, "모으는 중인 가수");
        assertThat(empty.get("status").asText()).isEqualTo("EMPTY");
        verify(digOnDemand, never()).request(eq(settledItunes), anyString());
    }

    @Test
    void 시드_형식과_장수가_잘못되면_400이고_모르는_아티스트는_404이다() throws Exception {
        User me = user("dig-invalid");

        request(me, "?seed=album:1").andExpect(status().isBadRequest());
        request(me, "?seed=artist:abc").andExpect(status().isBadRequest());
        request(me, "?size=0").andExpect(status().isBadRequest());
        request(me, "?size=21").andExpect(status().isBadRequest());
        request(me, "?seed=artist:" + IDS.incrementAndGet()).andExpect(status().isNotFound());
    }

    private JsonNode session(User user, String query) throws Exception {
        String body = request(user, query).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString();
        return objectMapper.readTree(body);
    }

    private ResultActions request(User user, String query) throws Exception {
        return mockMvc.perform(get("/api/dig/session" + query)
                .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId())));
    }

    private static Map<Long, JsonNode> cardsByTrackId(JsonNode body) {
        Map<Long, JsonNode> cards = new HashMap<>();
        body.get("cards").forEach(card -> cards.put(card.at("/song/itunesTrackId").asLong(), card));
        return cards;
    }

    private User user(String prefix) {
        return userRepository.save(new User(prefix + "-" + IDS.incrementAndGet(), "encoded"));
    }

    private long artist(long itunesArtistId, String name) {
        return jdbc.queryForObject("INSERT INTO artists (itunes_artist_id, name) VALUES (?, ?) RETURNING id",
                Long.class, itunesArtistId, name);
    }

    private long song(long itunesArtistId, String title) {
        return songWithArtist(itunesArtistId, title, "가수 " + itunesArtistId);
    }

    // 곡 ID와 iTunes 곡 번호를 같게 맞추지 않으므로 trackIdOf로 읽음
    private long songWithArtist(long itunesArtistId, String title, String artistName) {
        return jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count, genre)
                VALUES (?, ?, ?, ?, 2020, 0, 0, 0, 'Alternative') RETURNING id
                """, Long.class, IDS.incrementAndGet(), title, artistName, itunesArtistId);
    }

    private long chartSong(String title) {
        long id = song(IDS.incrementAndGet(), title);
        chart(id);
        return id;
    }

    private long trackIdOf(long songId) {
        return jdbc.queryForObject("SELECT itunes_track_id FROM songs WHERE id = ?", Long.class, songId);
    }

    private String artistNameOf(long songId) {
        return jdbc.queryForObject("SELECT artist FROM songs WHERE id = ?", String.class, songId);
    }

    private void digTrack(long artistId, long songId, int position) {
        jdbc.update("INSERT INTO artist_dig_tracks (artist_id, song_id, position) VALUES (?, ?, ?)", artistId, songId,
                position);
    }

    private void link(long seedArtistId, long similarArtistId, int position) {
        jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score, similar_artist_id)
                VALUES (?, ?, ?, '비슷한 가수', 50, ?)
                """, seedArtistId, position, "mbid-" + similarArtistId, similarArtistId);
    }

    private void review(User user, long songId, int ratingHalf, LocalDateTime createdAt) {
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) VALUES (?, ?, ?, ?, 0)",
                user.getId(), songId, ratingHalf, Timestamp.valueOf(createdAt));
    }

    private void follow(User follower, User followee) {
        jdbc.update("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)",
                follower.getId(), followee.getId());
    }

    private long list(User owner, String title, boolean isPrivate) {
        return jdbc.queryForObject("""
                INSERT INTO lists (user_id, title, is_private, created_at, updated_at)
                VALUES (?, ?, ?, LOCALTIMESTAMP, LOCALTIMESTAMP) RETURNING id
                """, Long.class, owner.getId(), title, isPrivate);
    }

    private void listItem(long listId, long songId, int position) {
        jdbc.update("INSERT INTO list_items (list_id, position, song_id, created_at) VALUES (?, ?, ?, LOCALTIMESTAMP)",
                listId, position, songId);
    }

    private void chart(long songId) {
        jdbc.update("""
                INSERT INTO chart_entries (country, chart_type, rank, song_id, fetched_at)
                VALUES ('KR', 'SONGS', ?, ?, LOCALTIMESTAMP)
                """, chartRank.incrementAndGet(), songId);
    }

    private void feedback(User user, long songId, String action, LocalDateTime updatedAt) {
        jdbc.update("""
                INSERT INTO dig_feedback (user_id, song_id, action, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """, user.getId(), songId, action, Timestamp.valueOf(updatedAt), Timestamp.valueOf(updatedAt));
    }
}
