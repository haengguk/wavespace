package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.GenreSongFilter;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SavedSeedRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SeedRow;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.PreviewService;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.SongVersionFixture;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.web.client.ResourceAccessException;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
    @Autowired
    private DigCandidateRepository candidateRepository;

    private final Set<Long> withoutPreview = new HashSet<>();
    private final AtomicInteger chartRank = new AtomicInteger();
    private final List<Long> neighborOwners = new ArrayList<>();

    @BeforeEach
    void setUp() {
        reset(itunesClient, digOnDemand);
        cacheManager.getCache(CacheConfig.ITUNES_PREVIEW).clear();
        jdbc.update("DELETE FROM chart_entries");
        jdbc.update("DELETE FROM genre_top_tracks");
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

    // 다른 테스트의 이웃 계산이 이 줄을 모르고 남겨 두지 않도록 직접 넣은 이웃 줄만 지움
    @AfterEach
    void tearDown() {
        neighborOwners.forEach(userId -> jdbc.update("DELETE FROM taste_neighbors WHERE user_id = ?", userId));
        neighborOwners.clear();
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
    void 내_취향_세션은_팔로우하지_않은_70퍼센트_이상_이웃이_4점5_이상_준_곡을_가까운_이웃을_근거로_낸다() throws Exception {
        User me = user("dig-taste-me");
        User close = user("dig-taste-close");
        User next = user("dig-taste-next");
        User followed = user("dig-taste-followed");
        User far = user("dig-taste-far");
        neighbor(me, close, 80, "60.00");
        neighbor(me, next, 75, "50.00");
        neighbor(me, followed, 90, "70.00");
        neighbor(me, far, 60, "45.00");
        follow(me, followed);
        LocalDateTime recently = LocalDateTime.now().minusDays(3);
        long shared = song(IDS.incrementAndGet(), "두 이웃이 높게 평가한 곡");
        review(next, shared, 9, recently);
        review(close, shared, 10, recently.minusDays(1));
        long nextOnly = song(IDS.incrementAndGet(), "다음 이웃만 평가한 곡");
        review(next, nextOnly, 9, recently);
        long lukewarm = song(IDS.incrementAndGet(), "4점을 준 곡");
        review(close, lukewarm, 8, recently);
        long farSong = song(IDS.incrementAndGet(), "먼 이웃의 곡");
        review(far, farSong, 10, recently);
        long heard = song(IDS.incrementAndGet(), "내가 이미 평가한 곡");
        review(close, heard, 10, recently);
        review(me, heard, 6, recently);
        long followedSong = song(IDS.incrementAndGet(), "팔로우한 이웃의 곡");
        review(followed, followedSong, 10, recently);

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, ""));

        assertThat(cards.keySet()).contains(trackIdOf(shared), trackIdOf(nextOnly), trackIdOf(followedSong))
                .doesNotContain(trackIdOf(lukewarm), trackIdOf(farSong), trackIdOf(heard));
        JsonNode byNeighbors = cards.get(trackIdOf(shared));
        assertThat(byNeighbors.get("source").asText()).isEqualTo("TASTE_NEIGHBOR");
        // 같은 곡을 평가한 이웃이 여럿이면 순위가 앞선 이웃 한 명과 전체 인원
        assertThat(byNeighbors.at("/reason/users/0/id").asLong()).isEqualTo(close.getId());
        assertThat(byNeighbors.at("/reason/users/0/username").asText()).isEqualTo(close.getUsername());
        assertThat(byNeighbors.at("/reason/users/0/matchPercent").asInt()).isEqualTo(80);
        assertThat(byNeighbors.at("/reason/users/0/rating").decimalValue()).isEqualByComparingTo("5.0");
        assertThat(byNeighbors.at("/reason/totalUserCount").asInt()).isEqualTo(2);
        assertThat(cards.get(trackIdOf(nextOnly)).at("/reason/users/0/matchPercent").asInt()).isEqualTo(75);
        // 팔로우한 이웃의 평가는 친구 평가로만 나오고 퍼센트를 붙이지 않음
        JsonNode byFriend = cards.get(trackIdOf(followedSong));
        assertThat(byFriend.get("source").asText()).isEqualTo("FRIEND_RATING");
        assertThat(byFriend.at("/reason/users/0/matchPercent").isNull()).isTrue();
    }

    @Test
    void 취향_이웃이_낼_곡이_없으면_그_몫은_다른_소스가_채운다() throws Exception {
        User me = user("dig-taste-alone");
        User close = user("dig-taste-alone-close");
        neighbor(me, close, 80, "60.00");
        long heard = song(IDS.incrementAndGet(), "이미 평가한 곡");
        review(close, heard, 10, LocalDateTime.now().minusDays(2));
        review(me, heard, 6, LocalDateTime.now().minusDays(2));
        for (int index = 0; index < 12; index++) {
            chartSong("차트 곡 " + index);
        }

        JsonNode body = session(me, "");

        assertThat(body.get("cards")).hasSize(12);
        body.get("cards").forEach(card -> assertThat(card.get("source").asText()).isEqualTo("CHART"));
    }

    @Test
    void 취향_이웃이_없으면_그_몫을_내준_장르_인기곡이_예전_몫만큼_나온다() throws Exception {
        User me = user("dig-taste-none");
        long anchor = song(IDS.incrementAndGet(), "높게 평가한 곡");
        review(me, anchor, 9, LocalDateTime.now().minusDays(2));
        long list = list(user("dig-taste-none-curator"), "남는 자리를 채우는 리스트", false);
        listItem(list, anchor, 1);
        for (int position = 2; position <= 18; position++) {
            listItem(list, song(IDS.incrementAndGet(), "리스트 곡 " + position), position);
        }
        jdbc.update("INSERT INTO user_preferred_genres (user_id, genre) VALUES (?, 'JAZZ')", me.getId());
        for (int position = 1; position <= 4; position++) {
            genreTop("JAZZ", song(IDS.incrementAndGet(), "재즈 인기곡 " + position), position);
        }

        JsonNode body = session(me, "");

        // 비슷한 아티스트가 없어 남는 자리는 리스트 곡이 채우고, 장르 인기곡은 이웃이 생기기 전 몫(2)을 그대로 받음
        Map<String, Integer> bySource = new HashMap<>();
        body.get("cards").forEach(card -> bySource.merge(card.get("source").asText(), 1, Integer::sum));
        assertThat(bySource).containsEntry("GENRE_TOP", 2).containsEntry("LIST_NEIGHBOR", 10).hasSize(2);
        jdbc.update("DELETE FROM user_preferred_genres WHERE user_id = ?", me.getId());
    }

    @Test
    void 친구_평가는_좋아하는_장르이면서_모르는_아티스트의_곡만_두_장까지_나온다() throws Exception {
        User me = user("dig-friend-taste");
        User friend = user("dig-friend-taste-friend");
        follow(me, friend);
        jdbc.update("INSERT INTO user_preferred_genres (user_id, genre) VALUES (?, 'JAZZ')", me.getId());
        charts(12);
        Set<Long> liked = new HashSet<>();
        for (int index = 1; index <= 4; index++) {
            long songId = songWithGenre(IDS.incrementAndGet(), "좋아하는 장르의 곡 " + index, "Smooth Jazz");
            review(friend, songId, 10, LocalDateTime.now().minusDays(index));
            liked.add(trackIdOf(songId));
        }
        long otherGenre = friendSong(friend, "다른 장르의 곡");
        long knownItunes = IDS.incrementAndGet();
        review(me, song(knownItunes, "들어 본 곡"), 6, LocalDateTime.now().minusDays(1));
        long known = songWithGenre(knownItunes, "아는 가수의 곡", "Smooth Jazz");
        review(friend, known, 10, LocalDateTime.now().minusHours(1));

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, ""));

        assertThat(cards).hasSize(12).doesNotContainKeys(trackIdOf(otherGenre), trackIdOf(known));
        assertThat(cards.entrySet().stream()
                .filter(card -> card.getValue().get("source").asText().equals("FRIEND_RATING"))
                .map(Map.Entry::getKey)).hasSize(2).isSubsetOf(liked);
        jdbc.update("DELETE FROM user_preferred_genres WHERE user_id = ?", me.getId());
    }

    @Test
    void 직접_고르기_새로운_곡에서는_취향_이웃의_곡도_모르는_아티스트의_곡만_고른다() throws Exception {
        User me = user("dig-taste-new");
        User close = user("dig-taste-new-close");
        neighbor(me, close, 80, "60.00");
        long knownItunes = IDS.incrementAndGet();
        review(me, song(knownItunes, "아는 가수의 곡"), 6, LocalDateTime.now().minusDays(5));
        long knownSong = song(knownItunes, "아는 가수의 다른 곡");
        review(close, knownSong, 10, LocalDateTime.now().minusDays(2));
        long unknownSong = song(IDS.incrementAndGet(), "모르는 가수의 곡");
        review(close, unknownSong, 10, LocalDateTime.now().minusDays(2));

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, "?familiarity=NEW"));

        assertThat(cards.keySet()).contains(trackIdOf(unknownSong)).doesNotContain(trackIdOf(knownSong));
        assertThat(cards.get(trackIdOf(unknownSong)).get("source").asText()).isEqualTo("TASTE_NEIGHBOR");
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
    void 평가_쪽_후보가_훨씬_많아도_담은_아티스트와_비슷한_아티스트_카드가_2장은_나온다() throws Exception {
        User me = user("dig-saved-min");
        ratedSeeds(me, 6, 10);
        SavedArtist saved = savedArtist(me, "담은 가수", 1);
        List<Long> savedTracks = similarTracks(saved.artistId(), 2, 1);

        Map<Long, JsonNode> taste = cardsByTrackId(session(me, ""));
        Map<Long, JsonNode> fresh = cardsByTrackId(session(me, "?familiarity=NEW"));

        assertThat(taste).hasSize(12).containsKeys(savedTracks.toArray(Long[]::new));
        assertThat(fresh).hasSize(12).containsKeys(savedTracks.toArray(Long[]::new));
        assertThat(taste.get(savedTracks.get(0)).at("/reason/seedKind").asText()).isEqualTo("DIG_SAVE");
        assertThat(taste.get(savedTracks.get(0)).at("/reason/seedArtist/name").asText()).isEqualTo("담은 가수");
    }

    @Test
    void 평가와_담기_양쪽과_비슷한_아티스트는_평가_쪽을_근거로_한다() throws Exception {
        User me = user("dig-saved-both");
        long ratedItunes = IDS.incrementAndGet();
        long ratedArtist = artist(ratedItunes, "평가한 가수");
        review(me, song(ratedItunes, "평가한 곡"), 9, LocalDateTime.now().minusDays(30));
        SavedArtist saved = savedArtist(me, "담은 가수", 1);
        long similarItunes = IDS.incrementAndGet();
        long similar = artist(similarItunes, "양쪽과 비슷한 가수");
        link(ratedArtist, similar, 1);
        link(saved.artistId(), similar, 1);
        long similarSong = song(similarItunes, "양쪽과 비슷한 곡");
        digTrack(similar, similarSong, 1);

        JsonNode card = cardsByTrackId(session(me, "")).get(trackIdOf(similarSong));

        assertThat(card.at("/reason/seedKind").asText()).isEqualTo("RATING");
        assertThat(card.at("/reason/seedArtist/name").asText()).isEqualTo("평가한 가수");
    }

    @Test
    void 쓸_곡이_없는_담은_아티스트는_자리를_차지하지_않고_다음_아티스트가_쓴다() throws Exception {
        User me = user("dig-saved-unusable");
        ratedSeeds(me, 10, 1);
        // 더 최근에 담았지만 이어진 아티스트가 없거나, 있어도 곡을 아직 모으지 않은 아티스트들
        for (int index = 1; index <= 4; index++) {
            savedArtist(me, "아직 모으지 않은 가수 " + index, index);
        }
        SavedArtist withoutTracks = savedArtist(me, "곡이 없는 가수와만 이어진 가수", 5);
        link(withoutTracks.artistId(), artist(IDS.incrementAndGet(), "곡이 없는 가수"), 1);
        SavedArtist usable = savedArtist(me, "곡이 있는 가수", 6);
        long track = similarTracks(usable.artistId(), 1, 1).get(0);

        JsonNode card = cardsByTrackId(session(me, "")).get(track);

        assertThat(card).isNotNull();
        assertThat(card.at("/reason/seedKind").asText()).isEqualTo("DIG_SAVE");
        assertThat(card.at("/reason/seedArtist/name").asText()).isEqualTo("곡이 있는 가수");
    }

    @Test
    void 열한_번째_뒤로_이어진_아티스트에만_곡이_있어도_담은_아티스트가_시드가_된다() throws Exception {
        User me = user("dig-saved-far");
        ratedSeeds(me, 10, 1);
        SavedArtist saved = savedArtist(me, "11번째부터 곡이 있는 가수", 1);
        for (int position = 1; position <= 10; position++) {
            link(saved.artistId(), artist(IDS.incrementAndGet(), "곡이 없는 가수 " + position), position);
        }
        long track = similarTracks(saved.artistId(), 1, 30).get(0);

        JsonNode card = cardsByTrackId(session(me, "")).get(track);

        assertThat(card).isNotNull();
        assertThat(card.get("source").asText()).isEqualTo("SIMILAR_ARTIST");
        assertThat(card.at("/reason/seedArtist/name").asText()).isEqualTo("11번째부터 곡이 있는 가수");
    }

    @Test
    void 열_번째까지의_비슷한_아티스트를_다_쓴_뒤에만_그_뒤의_아티스트가_나온다() throws Exception {
        User me = user("dig-near-first");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "평가한 가수");
        review(me, song(seedItunes, "평가한 곡"), 9, LocalDateTime.now().minusDays(1));
        List<Long> near = similarTracks(seed, 10, 1);
        List<Long> far = similarTracks(seed, 20, 11);

        Map<Long, JsonNode> ten = cardsByTrackId(session(me, "?size=10"));
        Map<Long, JsonNode> twenty = cardsByTrackId(session(me, "?size=20"));
        Map<Long, JsonNode> seeded = cardsByTrackId(session(me, "?seed=artist:" + seedItunes + "&size=20"));

        assertThat(ten.keySet()).containsExactlyInAnyOrderElementsOf(near);
        assertThat(twenty.keySet()).hasSize(20).containsAll(near);
        assertThat(far).filteredOn(twenty::containsKey).hasSize(10);
        // 아티스트 화면에서 시작한 세션은 화면에 보이는 열 명 그대로
        assertThat(seeded.keySet()).containsAll(near).doesNotContainAnyElementsOf(far);
    }

    @Test
    void 낼_곡을_다_판단한_담은_아티스트도_자리를_차지하지_않고_다음_아티스트가_쓴다() throws Exception {
        User me = user("dig-saved-used-up");
        ratedSeeds(me, 10, 0);
        for (int index = 1; index <= 4; index++) {
            SavedArtist usedUp = savedArtist(me, "다 판단한 가수 " + index, index);
            digTrack(usedUp.artistId(), usedUp.songId(), 1);
            long similarTrack = similarTracks(usedUp.artistId(), 1, 1).get(0);
            feedback(me, songIdOf(similarTrack), "SKIP", LocalDateTime.now().minusDays(index));
        }
        SavedArtist usable = savedArtist(me, "곡이 남은 가수", 5);
        long own = song(usable.itunesArtistId(), "담은 가수의 다른 곡");
        digTrack(usable.artistId(), own, 1);
        long track = similarTracks(usable.artistId(), 1, 1).get(0);

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, ""));

        assertThat(cards).containsOnlyKeys(trackIdOf(own), track);
        assertThat(cards.get(track).at("/reason/seedArtist/name").asText()).isEqualTo("곡이 남은 가수");
        assertThat(cards.get(trackIdOf(own)).at("/reason/seedKind").asText()).isEqualTo("DIG_SAVE");
    }

    @Test
    void 담은_아티스트_조회는_판단했거나_내려간_곡과_아는_아티스트의_곡을_남은_곡으로_치지_않는다() {
        User me = user("dig-saved-left");
        LocalDateTime now = LocalDateTime.now();
        SavedArtist judged = savedArtist(me, "본인 곡을 다 판단한 가수", 1);
        digTrack(judged.artistId(), judged.songId(), 1);
        SavedArtist again = savedArtist(me, "넘긴 지 90일이 지난 가수", 2);
        long skippedLongAgo = song(again.itunesArtistId(), "오래전에 넘긴 곡");
        digTrack(again.artistId(), skippedLongAgo, 1);
        feedback(me, skippedLongAgo, "SKIP", now.minusDays(91));
        SavedArtist removed = savedArtist(me, "이어진 가수의 곡이 내려간 가수", 3);
        jdbc.update("UPDATE songs SET catalog_status = 'REMOVED' WHERE itunes_track_id = ?",
                similarTracks(removed.artistId(), 1, 1).get(0));
        SavedArtist knownOnly = savedArtist(me, "아는 가수와만 이어진 가수", 4);
        long knownTrack = similarTracks(knownOnly.artistId(), 1, 1).get(0);
        review(me, song(itunesArtistOf(songIdOf(knownTrack)), "아는 가수의 다른 곡"), 4, now.minusDays(10));
        SavedArtist partly = savedArtist(me, "이어진 가수의 곡이 하나 남은 가수", 5);
        List<Long> tracks = similarTracks(partly.artistId(), 2, 1);
        feedback(me, songIdOf(tracks.get(0)), "SKIP", now.minusDays(3));

        assertThat(candidateRepository.findSavedSeeds(me.getId(),
                candidateRepository.findKnownItunesArtistIds(me.getId()), now.minusDays(90), now.minusDays(90), 10))
                .extracting(SavedSeedRow::name, SavedSeedRow::hasOwnTracks, SavedSeedRow::hasSimilarTracks)
                .containsExactly(tuple("본인 곡을 다 판단한 가수", false, false),
                        tuple("넘긴 지 90일이 지난 가수", true, false),
                        tuple("이어진 가수의 곡이 내려간 가수", false, false),
                        tuple("아는 가수와만 이어진 가수", false, false),
                        tuple("이어진 가수의 곡이 하나 남은 가수", false, true));
    }

    @Test
    void 본인_곡만_있는_담은_아티스트는_내_취향과_친숙한_곡에서_다른_곡으로_나온다() throws Exception {
        User me = user("dig-saved-own");
        ratedSeeds(me, 10, 0);
        SavedArtist saved = savedArtist(me, "본인 곡만 있는 가수", 1);
        long other = song(saved.itunesArtistId(), "담은 가수의 다른 곡");
        digTrack(saved.artistId(), other, 1);

        for (String query : List.of("", "?familiarity=FAMILIAR")) {
            JsonNode card = cardsByTrackId(session(me, query)).get(trackIdOf(other));
            assertThat(card).isNotNull();
            assertThat(card.get("source").asText()).isEqualTo("KNOWN_ARTIST");
            assertThat(card.at("/reason/seedKind").asText()).isEqualTo("DIG_SAVE");
        }
    }

    @Test
    void 담기를_되돌리면_다음_세션의_시드에서_빠진다() throws Exception {
        User me = user("dig-saved-undo");
        SavedArtist saved = savedArtist(me, "담은 가수", 1);
        long track = similarTracks(saved.artistId(), 1, 1).get(0);
        assertThat(cardsByTrackId(session(me, ""))).containsKey(track);

        mockMvc.perform(delete("/api/dig/feedback/" + trackIdOf(saved.songId()))
                        .header("Authorization", "Bearer " + jwtUtil.createJwtToken(me.getId())))
                .andExpect(status().is2xxSuccessful());

        assertThat(cardsByTrackId(session(me, ""))).doesNotContainKey(track);
    }

    @Test
    void 아티스트_시드_세션에는_담은_아티스트의_몫이_없다() throws Exception {
        User me = user("dig-saved-seed-session");
        SavedArtist saved = savedArtist(me, "담은 가수", 1);
        similarTracks(saved.artistId(), 2, 1);
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "고른 가수");
        List<Long> tracks = similarTracks(seed, 2, 1);

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, "?seed=artist:" + seedItunes));

        assertThat(cards.keySet()).containsExactlyInAnyOrderElementsOf(tracks);
    }

    @Test
    void 담은_아티스트_조회는_마지막으로_담은_순이고_최근에_담은_곡만_세며_곡이_있는지를_용도별로_알려준다() {
        User me = user("dig-saved-query");
        SavedArtist older = savedArtist(me, "본인 곡만 있는 가수", 5);
        digTrack(older.artistId(), song(older.itunesArtistId(), "본인 곡"), 1);
        feedback(me, song(older.itunesArtistId(), "더 담은 곡"), "SAVE", LocalDateTime.now().minusDays(80));
        feedback(me, song(older.itunesArtistId(), "오래전에 담은 곡"), "SAVE", LocalDateTime.now().minusDays(120));
        feedback(me, song(older.itunesArtistId(), "넘긴 곡"), "SKIP", LocalDateTime.now().minusDays(1));
        SavedArtist newer = savedArtist(me, "비슷한 가수의 곡만 있는 가수", 2);
        link(newer.artistId(), newer.artistId(), 1);
        similarTracks(newer.artistId(), 1, 2);

        // 자기 자신으로 이어진 연결은 상위 순위에서 빠지므로, 한 명만 봐도 두 번째 연결이 잡힘
        LocalDateTime since = LocalDateTime.now().minusDays(90);
        assertThat(candidateRepository.findSavedSeeds(me.getId(),
                candidateRepository.findKnownItunesArtistIds(me.getId()), since, since, 1))
                .containsExactly(
                        new SavedSeedRow(newer.artistId(), newer.itunesArtistId(), "비슷한 가수의 곡만 있는 가수", 1,
                                false, true),
                        new SavedSeedRow(older.artistId(), older.itunesArtistId(), "본인 곡만 있는 가수", 2, true,
                                false));
    }

    @Test
    void 평가_쪽_시드_조회는_담기를_빼고_담기를_포함하면_예전처럼_나중에_듣기와_최근_순으로_섞인다() {
        User me = user("dig-seed-query");
        long ratedItunes = IDS.incrementAndGet();
        artist(ratedItunes, "평가한 가수");
        review(me, song(ratedItunes, "평가한 곡"), 8, LocalDateTime.now().minusDays(30));
        savedArtist(me, "담은 가수", 1);
        long laterItunes = IDS.incrementAndGet();
        artist(laterItunes, "나중에 들을 가수");
        listenLater(me, song(laterItunes, "나중에 들을 곡"), LocalDateTime.now().minusDays(2));
        // 나중에 듣기보다 담기가 최근이라 담기를 포함하면 담기로 잡히는 아티스트
        SavedArtist both = savedArtist(me, "둘 다 한 가수", 3);
        listenLater(me, song(both.itunesArtistId(), "둘 다 한 가수의 곡"), LocalDateTime.now().minusDays(4));

        assertThat(candidateRepository.findSeeds(me.getId(), 8, true, 10)).extracting(SeedRow::name, SeedRow::kind)
                .containsExactly(tuple("평가한 가수", "RATING"), tuple("담은 가수", "DIG_SAVE"),
                        tuple("나중에 들을 가수", "LISTEN_LATER"), tuple("둘 다 한 가수", "DIG_SAVE"));
        assertThat(candidateRepository.findSeeds(me.getId(), 8, false, 10)).extracting(SeedRow::name, SeedRow::kind)
                .containsExactly(tuple("평가한 가수", "RATING"), tuple("나중에 들을 가수", "LISTEN_LATER"),
                        tuple("둘 다 한 가수", "LISTEN_LATER"));
    }

    @Test
    void 두_곡을_넘긴_아티스트는_친구_평가로도_나오지_않고_한_곡만_넘겼거나_담은_목록에서_뺀_것이면_나온다() throws Exception {
        User me = user("dig-rest");
        User friend = user("dig-rest-friend");
        follow(me, friend);
        charts(12);
        long resting = friendSong(friend, "두 곡 넘긴 가수의 곡");
        skips(me, resting, 20, 5);
        long skippedOnce = friendSong(friend, "한 곡 넘긴 가수의 곡");
        skips(me, skippedOnce, 5);
        long removedFromSaved = friendSong(friend, "담은 목록에서 뺀 가수의 곡");
        long itunesArtistId = itunesArtistOf(removedFromSaved);
        // 담은 곡 목록의 [빼기]는 출처 없이 저장됨
        feedback(me, song(itunesArtistId, "뺀 곡 1"), "SKIP", LocalDateTime.now().minusDays(5));
        feedback(me, song(itunesArtistId, "뺀 곡 2"), "SKIP", LocalDateTime.now().minusDays(4));

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, ""));

        assertThat(cards).hasSize(12).containsKeys(trackIdOf(skippedOnce), trackIdOf(removedFromSaved))
                .doesNotContainKey(trackIdOf(resting));
    }

    @Test
    void 마지막으로_넘긴_지_30일이_지났거나_90일_안에_넘긴_곡이_하나뿐이면_다시_나온다() throws Exception {
        User me = user("dig-rest-over");
        User friend = user("dig-rest-over-friend");
        follow(me, friend);
        charts(12);
        long rested = friendSong(friend, "다 쉰 가수의 곡");
        skips(me, rested, 45, 31);
        long stillResting = friendSong(friend, "아직 쉬는 가수의 곡");
        skips(me, stillResting, 45, 29);
        long oldSkip = friendSong(friend, "오래전에 넘긴 가수의 곡");
        skips(me, oldSkip, 91, 5);

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, ""));

        assertThat(cards).hasSize(12).containsKeys(trackIdOf(rested), trackIdOf(oldSkip))
                .doesNotContainKey(trackIdOf(stillResting));
    }

    @Test
    void 담기_높은_평가_최애_나중에_듣기_중_하나라도_있으면_거듭_넘겨도_쉬지_않는다() throws Exception {
        User me = user("dig-rest-liked");
        // 아는 아티스트의 곡도 내는 출처는 차트. 쉬는 한 명을 빼면 딱 12곡
        charts(8);
        long saved = chartSong("담은 가수의 곡");
        feedback(me, song(itunesArtistOf(saved), "담은 곡"), "SAVE", LocalDateTime.now().minusDays(200));
        long rated = chartSong("높게 평가한 가수의 곡");
        review(me, song(itunesArtistOf(rated), "4점을 준 곡"), 8, LocalDateTime.now().minusDays(200));
        long picked = chartSong("최애 가수의 곡");
        jdbc.update("""
                INSERT INTO profile_picks (user_id, position, song_id, created_at)
                VALUES (?, 1, ?, LOCALTIMESTAMP)
                """, me.getId(), song(itunesArtistOf(picked), "최애 곡"));
        long later = chartSong("나중에 들을 가수의 곡");
        listenLater(me, song(itunesArtistOf(later), "나중에 들을 곡"), LocalDateTime.now().minusDays(200));
        long lukewarm = chartSong("3.5점을 준 가수의 곡");
        review(me, song(itunesArtistOf(lukewarm), "3.5점을 준 곡"), 7, LocalDateTime.now().minusDays(200));
        for (long songId : List.of(saved, rated, picked, later, lukewarm)) {
            skips(me, songId, 10, 5);
        }

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, ""));

        assertThat(cards).hasSize(12)
                .containsKeys(trackIdOf(saved), trackIdOf(rated), trackIdOf(picked), trackIdOf(later))
                .doesNotContainKey(trackIdOf(lukewarm));
        jdbc.update("DELETE FROM profile_picks WHERE user_id = ?", me.getId());
    }

    @Test
    void 쉬는_아티스트뿐이면_판을_비우지_않고_여러_출처에_겹쳐도_한_아티스트는_한_곡만_낸다() throws Exception {
        User me = user("dig-rest-only");
        User friend = user("dig-rest-only-friend");
        follow(me, friend);
        List<Long> artists = new ArrayList<>();
        for (int index = 1; index <= 3; index++) {
            long byFriend = friendSong(friend, "친구가 평가한 곡 " + index);
            chart(song(itunesArtistOf(byFriend), "차트에도 있는 곡 " + index));
            skips(me, byFriend, 10, 5);
            artists.add(itunesArtistOf(byFriend));
        }

        JsonNode body = session(me, "");

        assertThat(body.get("status").asText()).isEqualTo("READY");
        assertThat(body.get("cards")).extracting(card -> card.at("/song/itunesArtistId").asLong())
                .containsExactlyInAnyOrderElementsOf(artists);
    }

    @Test
    void 아티스트_시드의_첫_판에서는_다른_디깅에서_거듭_넘긴_아티스트도_쉬지_않는다() throws Exception {
        User me = user("dig-rest-seed-session");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "고른 가수");
        // 12장보다 많아야 쉬는 아티스트가 맨 뒤로 밀리는지 구분됨. 이어진 10명에 같은 장르 곡을 더함
        List<Long> tracks = similarTracks(seed, 10, 1);
        String genre = "Rest Genre " + seedItunes;
        songWithGenre(seedItunes, "시드 곡", genre);
        for (int index = 0; index < 12; index++) {
            songWithGenre(IDS.incrementAndGet(), "같은 장르 곡 " + index, genre);
        }
        skips(me, songIdOf(tracks.get(0)), 10, 5);

        assertThat(cardsByTrackId(session(me, "?seed=artist:" + seedItunes))).containsKey(tracks.get(0));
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

    // 가수 표기가 달라 제목과 가수로 비교하는 판본 거르기로는 서로 다른 곡
    @Test
    void 평가한_곡은_가수_표기가_다른_판도_후보에서_빠지고_같은_가수의_다른_곡은_남는다() throws Exception {
        User me = user("dig-version-rated");
        long itunes = IDS.incrementAndGet();
        long artistId = foundArtist(itunes, "IVE");
        long reviewed = songWithArtist(itunes, "Kitsch", "IVE");
        long sameSong = songWithArtist(itunes, "Kitsch", "아이브");
        long otherSong = songWithArtist(itunes, "I AM", "아이브");
        SongVersionFixture.group(jdbc, reviewed, sameSong);
        chart(sameSong);
        chart(otherSong);
        digTrack(artistId, sameSong, 1);
        digTrack(artistId, otherSong, 2);
        LocalDateTime skipSince = LocalDateTime.now().minusDays(90);
        assertThat(chartSongIds(me, skipSince)).containsExactlyInAnyOrder(sameSong, otherSong);

        review(me, reviewed, 4, LocalDateTime.now());

        assertThat(chartSongIds(me, skipSince)).containsExactly(otherSong);
        assertThat(candidateRepository.findDigTracks(List.of(artistId), me.getId(), skipSince))
                .extracting(row -> row.song().songId()).containsExactly(otherSong);
        assertThat(cardsByTrackId(session(me, "")).keySet()).containsExactly(trackIdOf(otherSong));
        jdbc.update("UPDATE reviews SET deleted_at = LOCALTIMESTAMP WHERE user_id = ?", me.getId());
        assertThat(chartSongIds(me, skipSince)).containsExactlyInAnyOrder(sameSong, otherSong);
    }

    @Test
    void 들은_기록과_나중에_듣기와_넘긴_판단은_그_판만_후보에서_뺀다() {
        User me = user("dig-version-marks");
        LocalDateTime now = LocalDateTime.now();
        long heard = song(IDS.incrementAndGet(), "들은 곡");
        jdbc.update("INSERT INTO listens (user_id, song_id, listened_on, created_at) VALUES (?, ?, CURRENT_DATE, ?)",
                me.getId(), heard, now);
        long saved = song(IDS.incrementAndGet(), "나중에 들을 곡");
        listenLater(me, saved, now);
        long skipped = song(IDS.incrementAndGet(), "넘긴 곡");
        feedback(me, skipped, "SKIP", now);
        List<Long> others = new ArrayList<>();
        for (long marked : List.of(heard, saved, skipped)) {
            long other = songWithArtist(itunesArtistOf(marked), "다른 판 " + marked, "다른 표기");
            SongVersionFixture.group(jdbc, marked, other);
            chart(marked);
            chart(other);
            others.add(other);
        }

        assertThat(chartSongIds(me, now.minusDays(90))).containsExactlyInAnyOrderElementsOf(others);
    }

    // 평가 하나로 두 판이 빠지므로, 빠질 곡 수를 평가 수로만 세면 남은 곡까지 읽지 못함
    @Test
    void 평가가_많은_순으로_고를_때_평가한_곡의_다른_판이_앞자리를_차지해도_뒤의_곡이_나온다() {
        User me = user("dig-version-genre");
        String genre = "Version Genre " + IDS.incrementAndGet();
        long reviewed = songWithGenre(IDS.incrementAndGet(), "평가한 곡", genre);
        long second = songWithGenre(itunesArtistOf(reviewed), "평가한 곡", genre);
        long third = songWithGenre(itunesArtistOf(reviewed), "평가한 곡", genre);
        long plain = songWithGenre(IDS.incrementAndGet(), "처음 보는 곡", genre);
        review(me, reviewed, 8, LocalDateTime.now());
        SongVersionFixture.group(jdbc, reviewed, second, third);

        assertThat(candidateRepository.findGenreSongs(me.getId(),
                new GenreSongFilter(List.of(genre.toLowerCase(Locale.ROOT)), null, null, null),
                LocalDateTime.now().minusDays(90), "salt", 1))
                .extracting(row -> row.song().songId()).containsExactly(plain);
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
        long seed = settledSeed(seedItunes, "고른 가수");
        digTrack(seed, songWithGenre(seedItunes, "고른 가수의 곡", "시드 전용 장르 " + seedItunes), 1);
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
        verify(digOnDemand, never()).request(any(), anyString(), anyList());
    }

    @Test
    void 아티스트_시드의_판을_이어_가면_나오지_않은_비슷한_아티스트를_다_쓴_뒤_한_다리_건넌_아티스트로_넓어진다() throws Exception {
        User me = user("dig-next-decks");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "고른 가수");
        List<Long> similar = similarTracks(seed, 12, 1);
        long via = artistIdOf(similar.get(0));
        List<Long> secondHop = similarTracks(via, 6, 1);

        List<JsonNode> decks = new ArrayList<>();
        for (int deck = 0; deck < 4; deck++) {
            JsonNode body = session(me, "?seed=artist:" + seedItunes + "&size=5");
            assertThat(body.get("status").asText()).isEqualTo("READY");
            assertThat(body.get("cards")).hasSize(deck < 3 ? 5 : 3);
            body.get("cards").forEach(card -> skipAsShown(me, card));
            decks.add(body);
        }

        List<Long> shown = decks.stream().flatMap(deck -> cardsByTrackId(deck).keySet().stream()).toList();
        assertThat(shown).doesNotHaveDuplicates().containsExactlyInAnyOrderElementsOf(
                Stream.concat(similar.stream(), secondHop.stream()).toList());
        assertThat(cardsByTrackId(decks.get(2)).keySet()).containsAll(similar.subList(10, 12));
        assertThat(cardsByTrackId(decks.get(3)).values()).allSatisfy(card -> {
            assertThat(card.get("source").asText()).isEqualTo("SIMILAR_OF_SIMILAR");
            assertThat(card.at("/reason/seedArtist/itunesArtistId").asLong()).isEqualTo(seedItunes);
            assertThat(card.at("/reason/seedKind").asText()).isEqualTo("SEED");
            assertThat(card.at("/reason/viaArtist/itunesArtistId").asLong())
                    .isEqualTo(itunesArtistOf(songIdOf(similar.get(0))));
        });
        // 화면이 돌려준 근거를 서버가 다시 확인해 시드까지 남겨야 다음 판이 이미 나온 아티스트로 앎
        assertThat(jdbc.queryForList("SELECT DISTINCT seed_artist_id FROM dig_feedback WHERE user_id = ?", Long.class,
                me.getId())).containsExactly(seed);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM dig_feedback WHERE user_id = ? AND source = 'SIMILAR_OF_SIMILAR'
                """, Integer.class, me.getId())).isEqualTo(6);
    }

    @Test
    void 한_다리_건넌_아티스트는_거쳐_가는_쪽과_도착한_쪽이_모두_시드와_장르가_맞고_여럿이_꼽을수록_먼저_나온다() throws Exception {
        User me = user("dig-second-hop-genre");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "Rapper");
        foreignSong(seedItunes, "Seed Song", "Hip-Hop/Rap");
        long firstVia = shownSimilar(me, seed, 1, "Hip-Hop/Rap");
        long secondVia = shownSimilar(me, seed, 2, "Hip-Hop/Rap");
        long idolVia = shownSimilar(me, seed, 3, "K-Pop");
        long once = secondHop("Hip-Hop/Rap", firstVia);
        long twice = secondHop("Hip-Hop/Rap", firstVia, secondVia);
        long otherGenre = secondHop("Classical", firstVia, secondVia);
        long throughIdol = secondHop("Hip-Hop/Rap", idolVia);

        JsonNode one = session(me, "?seed=artist:" + seedItunes + "&size=1");
        Map<Long, JsonNode> all = cardsByTrackId(session(me, "?seed=artist:" + seedItunes));

        assertThat(cardsByTrackId(one).keySet()).containsExactly(trackIdOf(twice));
        assertThat(all.keySet()).contains(trackIdOf(once), trackIdOf(twice)).doesNotContain(trackIdOf(otherGenre));
        // 아이돌을 거쳐야만 닿는 아티스트는 한 다리 건넌 카드가 아니라 같은 장르 곡으로만 나올 수 있음
        assertThat(all.getOrDefault(trackIdOf(throughIdol), objectMapper.createObjectNode()).path("source").asText())
                .isNotEqualTo("SIMILAR_OF_SIMILAR");
    }

    @Test
    void 아티스트_시드의_다음_판은_담았거나_높게_평가한_아티스트의_다른_곡을_오래된_순으로_두_장까지_낸다() throws Exception {
        User me = user("dig-liked-again");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "고른 가수");
        List<Long> similar = similarTracks(seed, 16, 1);
        long saved = songIdOf(similar.get(0));
        long rated = songIdOf(similar.get(1));
        long savedLater = songIdOf(similar.get(2));
        long skipped = songIdOf(similar.get(3));
        long savedAgain = secondTrack(saved);
        long ratedAgain = secondTrack(rated);
        long savedLaterAgain = secondTrack(savedLater);
        long skippedAgain = secondTrack(skipped);
        seedFeedback(me, saved, "SAVE", seed, 4);
        seedFeedback(me, rated, "RATE", seed, 3);
        review(me, rated, 9, LocalDateTime.now().minusDays(3));
        seedFeedback(me, savedLater, "SAVE", seed, 2);
        seedFeedback(me, skipped, "SKIP", seed, 5);
        // 시드 자신의 곡을 담은 적이 있어도 시드의 곡은 나오지 않음
        long seedSong = song(seedItunes, "시드 곡");
        long seedOther = song(seedItunes, "시드의 다른 곡");
        digTrack(seed, seedSong, 1);
        digTrack(seed, seedOther, 2);
        seedFeedback(me, seedSong, "SAVE", seed, 9);

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, "?seed=artist:" + seedItunes));

        assertThat(cards).hasSize(12).containsKeys(trackIdOf(savedAgain), trackIdOf(ratedAgain))
                .doesNotContainKeys(trackIdOf(savedLaterAgain), trackIdOf(skippedAgain), trackIdOf(seedOther));
        JsonNode savedCard = cards.get(trackIdOf(savedAgain));
        assertThat(savedCard.get("source").asText()).isEqualTo("KNOWN_ARTIST");
        assertThat(savedCard.at("/reason/seedKind").asText()).isEqualTo("DIG_SAVE");
        assertThat(savedCard.at("/reason/seedArtist/itunesArtistId").asLong()).isEqualTo(itunesArtistOf(saved));
        JsonNode ratedCard = cards.get(trackIdOf(ratedAgain));
        assertThat(ratedCard.at("/reason/seedKind").asText()).isEqualTo("RATING");
        assertThat(ratedCard.at("/reason/rating").decimalValue()).isEqualByComparingTo("4.5");
        // 담은 아티스트의 다른 곡도 판단하면 차례가 뒤로 가, 다음에는 기다리던 아티스트가 나옴
        skipAsShown(me, savedCard);
        assertThat(cardsByTrackId(session(me, "?seed=artist:" + seedItunes)))
                .containsKeys(trackIdOf(ratedAgain), trackIdOf(savedLaterAgain));
    }

    @Test
    void 아티스트_시드의_새_아티스트를_다_쓰면_오래된_순으로_돌아오고_같은_장르_곡과_거듭_넘긴_아티스트는_그_뒤이다() throws Exception {
        User me = user("dig-shown-again");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "고른 가수");
        String genre = "Shown Genre " + seedItunes;
        // 한글 제목이면 국내 시드가 되어 국내 몫이 먼저 나옴
        foreignSong(seedItunes, "Seed Song", genre);
        List<Long> similar = similarTracks(seed, 4, 1);
        List<Long> again = new ArrayList<>();
        for (int index = 0; index < 4; index++) {
            long shown = songIdOf(similar.get(index));
            again.add(trackIdOf(secondTrack(shown)));
            seedFeedback(me, shown, "SKIP", seed, 10 - index);
        }
        // 가장 오래전에 나왔지만 두 번 넘긴 아티스트
        skips(me, songIdOf(similar.get(0)), 12);
        long genreSong = trackIdOf(songWithGenre(IDS.incrementAndGet(), "같은 장르 곡", genre));
        // 같은 장르 곡으로 이미 나온 아티스트는 처음 나오는 같은 장르 아티스트보다 뒤
        long shownGenreItunes = IDS.incrementAndGet();
        seedFeedback(me, songWithGenre(shownGenreItunes, "넘긴 같은 장르 곡", genre), "SKIP", seed, 20);
        long shownGenreSong = trackIdOf(songWithGenre(shownGenreItunes, "다른 같은 장르 곡", genre));
        // 장르가 다른 같은 레이블 아티스트는 이미 나온 같은 장르 아티스트보다도 뒤
        label(seed, "LABEL", "Shown Label " + seedItunes);
        long idolItunes = IDS.incrementAndGet();
        long idol = foundArtist(idolItunes, "Idol");
        label(idol, "LABEL", "Shown Label " + seedItunes);
        long idolSong = foreignSong(idolItunes, "Idol Song", "Pop");
        digTrack(idol, idolSong, 1);

        assertThat(cardsByTrackId(session(me, "?seed=artist:" + seedItunes + "&size=2")).keySet())
                .containsExactlyInAnyOrder(again.get(1), again.get(2));
        assertThat(cardsByTrackId(session(me, "?seed=artist:" + seedItunes + "&size=4")).keySet())
                .containsExactlyInAnyOrder(again.get(1), again.get(2), again.get(3), genreSong);
        assertThat(cardsByTrackId(session(me, "?seed=artist:" + seedItunes + "&size=5")).keySet())
                .containsExactlyInAnyOrder(again.get(1), again.get(2), again.get(3), genreSong, shownGenreSong);
        assertThat(cardsByTrackId(session(me, "?seed=artist:" + seedItunes + "&size=6")).keySet())
                .containsExactlyInAnyOrder(again.get(1), again.get(2), again.get(3), genreSong, shownGenreSong,
                        trackIdOf(idolSong));
        assertThat(cardsByTrackId(session(me, "?seed=artist:" + seedItunes)).keySet())
                .containsExactlyInAnyOrder(again.get(0), again.get(1), again.get(2), again.get(3), genreSong,
                        shownGenreSong, trackIdOf(idolSong));
    }

    @Test
    void 아티스트_시드의_다음_판은_담은_아티스트를_두_장_넘게_내지_않고_낼_카드가_모자랄_때만_더_쓴다() throws Exception {
        User me = user("dig-liked-quota");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "고른 가수");
        String genre = "Quota Genre " + seedItunes;
        foreignSong(seedItunes, "Seed Song", genre);
        List<Long> similar = similarTracks(seed, 5, 1);
        List<Long> likedAgain = new ArrayList<>();
        for (int index = 0; index < 4; index++) {
            long saved = songIdOf(similar.get(index));
            likedAgain.add(trackIdOf(secondTrack(saved)));
            seedFeedback(me, saved, "SAVE", seed, 10 - index);
        }
        long restingAgain = trackIdOf(secondTrack(songIdOf(similar.get(4))));
        seedFeedback(me, songIdOf(similar.get(4)), "SKIP", seed, 11);
        skips(me, songIdOf(similar.get(4)), 12);
        List<Long> genreSongs = new ArrayList<>();
        for (int index = 0; index < 9; index++) {
            genreSongs.add(songWithGenre(IDS.incrementAndGet(), "같은 장르 곡 " + index, genre));
        }
        label(seed, "LABEL", "Quota Label " + seedItunes);
        long idolItunes = IDS.incrementAndGet();
        long idol = foundArtist(idolItunes, "Idol");
        label(idol, "LABEL", "Quota Label " + seedItunes);
        long idolSong = foreignSong(idolItunes, "Idol Song", "Pop");
        digTrack(idol, idolSong, 1);

        // 담은 지 오래된 두 아티스트만. 장르가 다른 곡까지 써서 열두 장이 되면 나머지 담은 아티스트는 나오지 않음
        List<Long> expected = new ArrayList<>(genreSongs.stream().map(this::trackIdOf).toList());
        expected.addAll(List.of(likedAgain.get(0), likedAgain.get(1), trackIdOf(idolSong)));
        assertThat(cardsByTrackId(session(me, "?seed=artist:" + seedItunes)).keySet())
                .containsExactlyInAnyOrderElementsOf(expected);

        genreSongs.forEach(song -> seedFeedback(me, song, "SKIP", seed, 1));
        seedFeedback(me, idolSong, "SKIP", seed, 1);

        // 낼 카드가 모자라면 거듭 넘긴 아티스트보다 먼저
        assertThat(cardsByTrackId(session(me, "?seed=artist:" + seedItunes + "&size=4")).keySet())
                .containsExactlyInAnyOrderElementsOf(likedAgain);
        assertThat(cardsByTrackId(session(me, "?seed=artist:" + seedItunes)).keySet())
                .containsExactlyInAnyOrder(likedAgain.get(0), likedAgain.get(1), likedAgain.get(2), likedAgain.get(3),
                        restingAgain);
    }

    @Test
    void 국내_시드의_다음_판은_국내_몫에_한_다리_건넌_국내_아티스트도_쓴다() throws Exception {
        User me = user("dig-domestic-second-hop");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "국내 밴드");
        songWithGenre(seedItunes, "국내 밴드의 곡", "Rock");
        long via = shownSimilar(me, seed, 1, "Rock");
        for (int position = 2; position <= 6; position++) {
            long itunes = IDS.incrementAndGet();
            long similar = foundArtist(itunes, "Foreign Band " + position);
            link(seed, similar, position);
            digTrack(similar, foreignSong(itunes, "Foreign Song " + position, "Rock"), 1);
        }
        long domesticItunes = IDS.incrementAndGet();
        long domestic = foundArtist(domesticItunes, "한 다리 건넌 국내 밴드");
        link(via, domestic, 9);
        long domesticSong = songWithGenre(domesticItunes, "한 다리 건넌 곡", "Rock");
        digTrack(domestic, domesticSong, 1);

        // 3장이면 국내 몫은 한 장
        Map<Long, JsonNode> cards = cardsByTrackId(session(me, "?seed=artist:" + seedItunes + "&size=3"));

        assertThat(cards).hasSize(3).containsKey(trackIdOf(domesticSong));
        assertThat(cards.get(trackIdOf(domesticSong)).get("source").asText()).isEqualTo("SIMILAR_OF_SIMILAR");
    }

    @Test
    void 아티스트_시드의_다음_판도_모으는_중이고_비슷한_아티스트가_모자라면_PREPARING이다() throws Exception {
        User me = user("dig-next-preparing");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "모으는 중인 가수");
        List<Long> similar = similarTracks(seed, 2, 1);
        link(seed, artist(IDS.incrementAndGet(), "아직 모르는 가수"), 3);
        seedFeedback(me, songIdOf(similar.get(0)), "SKIP", seed, 1);

        JsonNode body = session(me, "?seed=artist:" + seedItunes);

        assertThat(body.get("status").asText()).isEqualTo("PREPARING");
        assertThat(cardsByTrackId(body).keySet()).containsExactly(similar.get(1));
        verify(digOnDemand).request(eq(seedItunes), eq("모으는 중인 가수"), anyList());
    }

    @Test
    void 아티스트_시드의_대표곡을_아직_모으는_중이면_PREPARING이고_즉시_수집을_요청한다() throws Exception {
        User me = user("dig-preparing");
        long seedItunes = IDS.incrementAndGet();
        long seed = artist(seedItunes, "모으는 중인 가수");
        jdbc.update("UPDATE artists SET similar_status = 'FOUND', labels_checked_at = LOCALTIMESTAMP WHERE id = ?",
                seed);
        link(seed, artist(IDS.incrementAndGet(), "아직 모르는 가수"), 1);
        long collectedItunes = IDS.incrementAndGet();
        long collected = foundArtist(collectedItunes, "먼저 모은 가수");
        link(seed, collected, 2);
        long collectedSong = song(collectedItunes, "먼저 모은 곡");
        digTrack(collected, collectedSong, 1);
        long settledItunes = IDS.incrementAndGet();
        settledSeed(settledItunes, "다 모은 가수");

        JsonNode preparing = session(me, "?seed=artist:" + seedItunes);
        JsonNode empty = session(me, "?seed=artist:" + settledItunes);

        assertThat(preparing.get("status").asText()).isEqualTo("PREPARING");
        assertThat(cardsByTrackId(preparing).keySet()).containsExactly(trackIdOf(collectedSong));
        verify(digOnDemand).request(eq(seedItunes), eq("모으는 중인 가수"), anyList());
        assertThat(empty.get("status").asText()).isEqualTo("EMPTY");
        verify(digOnDemand, never()).request(eq(settledItunes), anyString(), anyList());
    }

    @Test
    void 아티스트_시드를_비슷한_아티스트로_둔_역방향_연결도_비슷한_아티스트_카드가_된다() throws Exception {
        User me = user("dig-reverse");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "작은 가수");
        String seedMbid = "mbid-seed-" + seedItunes;
        jdbc.update("UPDATE artists SET musicbrainz_id = ?, mbid_source = 'MUSICBRAINZ_NAME' WHERE id = ?", seedMbid,
                seed);
        long linkedItunes = IDS.incrementAndGet();
        long linkedArtist = foundArtist(linkedItunes, "시드를 아는 가수");
        link(linkedArtist, seed, 1);
        long linkedSong = song(linkedItunes, "연결된 곡");
        digTrack(linkedArtist, linkedSong, 1);
        long mbidItunes = IDS.incrementAndGet();
        long mbidArtist = foundArtist(mbidItunes, "MBID로만 아는 가수");
        jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score, similar_artist_id)
                VALUES (?, 1, ?, '작은 가수', 30, NULL)
                """, mbidArtist, seedMbid);
        long mbidSong = song(mbidItunes, "MBID 곡");
        digTrack(mbidArtist, mbidSong, 1);

        JsonNode body = session(me, "?seed=artist:" + seedItunes);

        assertThat(body.get("status").asText()).isEqualTo("READY");
        Map<Long, JsonNode> cards = cardsByTrackId(body);
        assertThat(cards.keySet()).containsExactlyInAnyOrder(trackIdOf(linkedSong), trackIdOf(mbidSong));
        assertThat(cards.values()).allSatisfy(card -> {
            assertThat(card.get("source").asText()).isEqualTo("SIMILAR_ARTIST");
            assertThat(card.at("/reason/seedArtist/itunesArtistId").asLong()).isEqualTo(seedItunes);
        });
    }

    @Test
    void 시드만_꼽았고_장르도_다른_아티스트는_서로_꼽는_아티스트와_같은_장르_곡을_다_쓴_뒤에만_나온다() throws Exception {
        User me = user("dig-one-sided");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "Seed Band");
        String genre = "One Sided Genre " + seedItunes;
        foreignSong(seedItunes, "Seed Song", genre);
        long popularItunes = IDS.incrementAndGet();
        long popular = settledSeed(popularItunes, "Popular Star");
        link(seed, popular, 1);
        long popularSong = foreignSong(popularItunes, "Popular Song", "Alternative");
        digTrack(popular, popularSong, 1);
        long mutualItunes = IDS.incrementAndGet();
        long mutual = settledSeed(mutualItunes, "Mutual Band");
        link(seed, mutual, 2);
        link(mutual, seed, 9);
        long mutualSong = foreignSong(mutualItunes, "Mutual Song", "Alternative");
        digTrack(mutual, mutualSong, 1);
        long genreSong = foreignSong(IDS.incrementAndGet(), "Genre Song", genre);

        JsonNode two = session(me, "?seed=artist:" + seedItunes + "&size=2");
        JsonNode all = session(me, "?seed=artist:" + seedItunes);

        assertThat(cardsByTrackId(two).keySet()).containsExactlyInAnyOrder(trackIdOf(mutualSong),
                trackIdOf(genreSong));
        assertThat(cardsByTrackId(all).keySet()).containsExactlyInAnyOrder(trackIdOf(mutualSong),
                trackIdOf(genreSong), trackIdOf(popularSong));
    }

    @Test
    void 상대가_꼽아_주지_않는_작은_아티스트도_장르가_맞는_비슷한_아티스트는_먼저_낸다() throws Exception {
        User me = user("dig-small-artist");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "Small Band");
        foreignSong(seedItunes, "Seed Song", "Rock");
        foreignSong(IDS.incrementAndGet(), "Same Genre Song", "Rock");
        long bigItunes = IDS.incrementAndGet();
        long big = settledSeed(bigItunes, "Big Indie Band");
        link(seed, big, 1);
        long bigSong = foreignSong(bigItunes, "Big Indie Song", "Alternative");
        digTrack(big, bigSong, 1);

        JsonNode body = session(me, "?seed=artist:" + seedItunes + "&size=1");

        assertThat(cardsByTrackId(body).keySet()).containsExactly(trackIdOf(bigSong));
    }

    @Test
    void 같은_레이블과_팬_평가도_시드와_장르가_맞는_곡만_같은_장르_곡보다_먼저_낸다() throws Exception {
        User me = user("dig-label-genre");
        User fan = user("dig-label-genre-fan");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "Indie Singer");
        String genre = "Label Genre " + seedItunes;
        long seedSong = foreignSong(seedItunes, "Seed Song", genre);
        label(seed, "LABEL", "OST Studio " + seedItunes);
        long idolItunes = IDS.incrementAndGet();
        long idol = foundArtist(idolItunes, "Idol");
        label(idol, "LABEL", "OST Studio " + seedItunes);
        long idolSong = foreignSong(idolItunes, "Idol Song", "Pop");
        digTrack(idol, idolSong, 1);
        long mateItunes = IDS.incrementAndGet();
        long mate = foundArtist(mateItunes, "Mate");
        label(mate, "LABEL", "OST Studio " + seedItunes);
        long mateOst = foreignSong(mateItunes, "Mate OST", "Soundtrack");
        digTrack(mate, mateOst, 1);
        long mateSong = foreignSong(mateItunes, "Mate Song", genre);
        digTrack(mate, mateSong, 2);
        review(fan, seedSong, 10, LocalDateTime.now().minusDays(1));
        long fanRock = foreignSong(IDS.incrementAndGet(), "Fan Rock", "Rock");
        review(fan, fanRock, 10, LocalDateTime.now().minusDays(1));
        long fanSong = foreignSong(IDS.incrementAndGet(), "Fan Song", genre);
        review(fan, fanSong, 9, LocalDateTime.now().minusDays(2));
        long genreSong = foreignSong(IDS.incrementAndGet(), "Genre Song", genre);

        JsonNode three = session(me, "?seed=artist:" + seedItunes + "&size=3");
        JsonNode all = session(me, "?seed=artist:" + seedItunes);

        // 같은 레이블 아티스트는 장르가 맞는 곡으로 냄
        assertThat(cardsByTrackId(three).keySet()).containsExactlyInAnyOrder(trackIdOf(mateSong), trackIdOf(fanSong),
                trackIdOf(genreSong));
        assertThat(cardsByTrackId(all).keySet()).containsExactlyInAnyOrder(trackIdOf(mateSong), trackIdOf(fanSong),
                trackIdOf(genreSong), trackIdOf(idolSong), trackIdOf(fanRock));
    }

    @Test
    void 서로_꼽는_아티스트가_열_명을_넘으면_열한_번째부터도_이어서_낸다() throws Exception {
        User me = user("dig-many-mutual");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "Well Known Band");
        for (int i = 1; i <= 13; i++) {
            long itunes = IDS.incrementAndGet();
            long mutual = settledSeed(itunes, "Mutual Band " + i);
            link(seed, mutual, i);
            link(mutual, seed, 1);
            digTrack(mutual, foreignSong(itunes, "Mutual Song " + i, "Alternative"), 1);
        }

        JsonNode body = session(me, "?seed=artist:" + seedItunes);

        assertThat(body.get("cards")).hasSize(12).allSatisfy(card ->
                assertThat(card.get("source").asText()).isEqualTo("SIMILAR_ARTIST"));
    }

    @Test
    void 같은_장르는_시드와_발매_시기가_가까운_곡을_먼저_낸다() throws Exception {
        User me = user("dig-era");
        long seedItunes = IDS.incrementAndGet();
        settledSeed(seedItunes, "New Band");
        String genre = "Era Genre " + seedItunes;
        foreignSong(seedItunes, "Seed Song", genre);
        long old = foreignSong(IDS.incrementAndGet(), "Old Song", genre);
        jdbc.update("UPDATE songs SET release_year = 1995, review_count = 90, average_rating = 5 WHERE id = ?", old);
        long recent = foreignSong(IDS.incrementAndGet(), "Recent Song", genre);
        jdbc.update("UPDATE songs SET release_year = 2016 WHERE id = ?", recent);
        // 옛 아티스트의 재발매 곡
        long veteranItunes = IDS.incrementAndGet();
        long reissue = foreignSong(veteranItunes, "Live 1965", genre);
        jdbc.update("UPDATE songs SET release_year = 2018, review_count = 90, average_rating = 5 WHERE id = ?", reissue);
        for (int year : new int[] {1965, 1976}) {
            long veteranSong = foreignSong(veteranItunes, "Song " + year, "Folk Genre " + seedItunes);
            jdbc.update("UPDATE songs SET release_year = ? WHERE id = ?", year, veteranSong);
        }

        JsonNode one = session(me, "?seed=artist:" + seedItunes + "&size=1");
        JsonNode all = session(me, "?seed=artist:" + seedItunes);

        assertThat(cardsByTrackId(one).keySet()).containsExactly(trackIdOf(recent));
        assertThat(cardsByTrackId(all).keySet()).containsExactlyInAnyOrder(trackIdOf(recent), trackIdOf(old),
                trackIdOf(reissue));
    }

    @Test
    void 뚜렷한_장르가_있는_국내_시드는_K_Pop이라는_이유만으로_아이돌_곡을_내지_않는다() throws Exception {
        User me = user("dig-kpop");
        long seedItunes = IDS.incrementAndGet();
        settledSeed(seedItunes, "국내 래퍼");
        songWithGenre(seedItunes, "케이팝으로 적힌 곡", "K-Pop");
        songWithGenre(seedItunes, "힙합으로 적힌 곡", "Korean Hip-Hop");
        long idolSong = songWithGenre(IDS.incrementAndGet(), "아이돌 곡", "K-Pop");
        long rapSong = songWithGenre(IDS.incrementAndGet(), "다른 래퍼의 곡", "Korean Hip-Hop");

        JsonNode body = session(me, "?seed=artist:" + seedItunes + "&size=20");

        assertThat(cardsByTrackId(body)).containsKey(trackIdOf(rapSong)).doesNotContainKey(trackIdOf(idolSong));
    }

    @Test
    void 비슷한_아티스트가_모자라면_같은_레이블_인디_유통사_시드를_좋아한_사람들의_평가_같은_장르_곡으로_채운다() throws Exception {
        User me = user("dig-fallback");
        User fan = user("dig-fan");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "레이블 가수");
        String genre = "Korean Indie " + seedItunes;
        long seedSong = songWithGenre(seedItunes, "시드 곡", genre);
        review(fan, seedSong, 9, LocalDateTime.now().minusDays(2));
        review(me, seedSong, 10, LocalDateTime.now().minusDays(2));
        label(seed, "LABEL", "작은 레이블 " + seedItunes);
        label(seed, "DISTRIBUTOR", "POCLANOS");
        label(seed, "DISTRIBUTOR", "YG PLUS");

        long labelItunes = IDS.incrementAndGet();
        long labelMate = foundArtist(labelItunes, "같은 레이블 가수");
        label(labelMate, "LABEL", "작은 레이블 " + seedItunes);
        long labelSong = song(labelItunes, "같은 레이블 곡");
        digTrack(labelMate, labelSong, 1);
        long distributorItunes = IDS.incrementAndGet();
        long distributorMate = foundArtist(distributorItunes, "같은 유통사 가수");
        label(distributorMate, "DISTRIBUTOR", "POCLANOS");
        long distributorSong = song(distributorItunes, "같은 유통사 곡");
        digTrack(distributorMate, distributorSong, 1);
        long bigItunes = IDS.incrementAndGet();
        long bigMate = foundArtist(bigItunes, "큰 유통사 가수");
        label(bigMate, "DISTRIBUTOR", "YG PLUS");
        long bigSong = song(bigItunes, "큰 유통사 곡");
        digTrack(bigMate, bigSong, 1);

        long fanSong = song(IDS.incrementAndGet(), "팬이 좋아한 곡");
        review(fan, fanSong, 8, LocalDateTime.now().minusDays(1));
        long mySong = song(IDS.incrementAndGet(), "내가 좋아한 곡");
        review(me, mySong, 10, LocalDateTime.now().minusDays(1));
        long genreSong = songWithGenre(IDS.incrementAndGet(), "같은 장르 곡", genre);

        JsonNode body = session(me, "?seed=artist:" + seedItunes);

        assertThat(body.get("status").asText()).isEqualTo("READY");
        Map<Long, JsonNode> cards = cardsByTrackId(body);
        assertThat(cards.keySet()).containsExactlyInAnyOrder(trackIdOf(labelSong), trackIdOf(distributorSong),
                trackIdOf(fanSong), trackIdOf(genreSong));
        assertThat(cards.get(trackIdOf(labelSong)).get("source").asText()).isEqualTo("LABEL_MATE");
        assertThat(cards.get(trackIdOf(labelSong)).at("/reason/label/name").asText())
                .isEqualTo("작은 레이블 " + seedItunes);
        assertThat(cards.get(trackIdOf(labelSong)).at("/reason/label/kind").asText()).isEqualTo("LABEL");
        assertThat(cards.get(trackIdOf(distributorSong)).at("/reason/label/kind").asText()).isEqualTo("DISTRIBUTOR");
        JsonNode fanCard = cards.get(trackIdOf(fanSong));
        assertThat(fanCard.get("source").asText()).isEqualTo("FAN_RATING");
        assertThat(fanCard.at("/reason/totalUserCount").asInt()).isEqualTo(1);
        assertThat(fanCard.at("/reason/users")).isEmpty();
        JsonNode genreCard = cards.get(trackIdOf(genreSong));
        assertThat(genreCard.get("source").asText()).isEqualTo("GENRE_CATALOG");
        assertThat(genreCard.at("/reason/genreLabel").asText()).isEqualTo(genre);
        assertThat(genreCard.at("/reason/seedArtist/itunesArtistId").asLong()).isEqualTo(seedItunes);
    }

    @Test
    void 해외_시드는_비슷한_아티스트로_10장을_채우면_대체_출처를_섞지_않는다() throws Exception {
        User me = user("dig-enough");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "Well Linked Band");
        label(seed, "LABEL", "Big Brother Recordings");
        String genre = "Enough Genre " + seedItunes;
        foreignSong(seedItunes, "Seed Song", genre);
        foreignSong(IDS.incrementAndGet(), "Same Genre Song", genre);
        songWithGenre(IDS.incrementAndGet(), "같은 장르 국내 곡", genre);
        for (int i = 1; i <= 10; i++) {
            long itunes = IDS.incrementAndGet();
            long similar = foundArtist(itunes, "Similar Band " + i);
            link(seed, similar, i);
            digTrack(similar, foreignSong(itunes, "Similar Song " + i, "Alternative"), 1);
        }

        JsonNode body = session(me, "?seed=artist:" + seedItunes);

        assertThat(body.get("cards")).hasSize(10);
        assertThat(body.get("cards")).allSatisfy(card ->
                assertThat(card.get("source").asText()).isEqualTo("SIMILAR_ARTIST"));
    }

    @Test
    void 국내_시드는_비슷한_아티스트로_10장을_채워도_국내_곡을_몫만큼_먼저_담는다() throws Exception {
        User me = user("dig-domestic");
        long seedItunes = IDS.incrementAndGet();
        long seed = settledSeed(seedItunes, "Seed Band");
        // 한글 표기·한국 장르 없이 국내 유통사 이름만으로 국내 판정
        label(seed, "DISTRIBUTOR", "Kakao Entertainment");
        label(seed, "LABEL", "작은 레이블 " + seedItunes);
        String genre = "Shoegaze " + seedItunes;
        String koreanGenre = "Korean Indie " + seedItunes;
        foreignSong(seedItunes, "Seed Song", genre);
        foreignSong(seedItunes, "Seed Song B", koreanGenre);
        for (int i = 1; i <= 10; i++) {
            long itunes = IDS.incrementAndGet();
            long similar = foundArtist(itunes, "Similar Band " + i);
            link(seed, similar, i);
            digTrack(similar, foreignSong(itunes, "Similar Song " + i, "Alternative"), 1);
        }

        long mateItunes = IDS.incrementAndGet();
        long mate = foundArtist(mateItunes, "Label Mate");
        label(mate, "LABEL", "작은 레이블 " + seedItunes);
        long mateSong = foreignSong(mateItunes, "Label Mate Song", genre);
        digTrack(mate, mateSong, 1);
        // 레이블 칸에 적힌 큰 유통사는 같은 레이블 근거가 아님
        label(seed, "LABEL", "STONE MUSIC");
        long stoneItunes = IDS.incrementAndGet();
        long stoneMate = foundArtist(stoneItunes, "Stone Music Band");
        label(stoneMate, "LABEL", "STONE MUSIC");
        long stoneSong = foreignSong(stoneItunes, "Stone Music Song", "Alternative");
        digTrack(stoneMate, stoneSong, 1);
        long hangulSong = songWithGenre(IDS.incrementAndGet(), "한글 제목 곡", genre);
        long koreanGenreSong = foreignSong(IDS.incrementAndGet(), "Korean Genre Song", koreanGenre);
        long labeledItunes = IDS.incrementAndGet();
        label(artist(labeledItunes, "Labeled Band"), "DISTRIBUTOR", "YG PLUS");
        long labeledSong = foreignSong(labeledItunes, "Labeled Song", genre);
        long foreignGenreSong = foreignSong(IDS.incrementAndGet(), "Foreign Genre Song", genre);

        JsonNode body = session(me, "?seed=artist:" + seedItunes);

        assertThat(body.get("status").asText()).isEqualTo("READY");
        Map<Long, JsonNode> cards = cardsByTrackId(body);
        assertThat(cards).hasSize(12);
        assertThat(cards.values()).filteredOn(card -> card.get("source").asText().equals("SIMILAR_ARTIST"))
                .hasSize(8);
        assertThat(cards).containsKeys(trackIdOf(mateSong), trackIdOf(hangulSong), trackIdOf(koreanGenreSong),
                trackIdOf(labeledSong));
        assertThat(cards).doesNotContainKeys(trackIdOf(foreignGenreSong), trackIdOf(stoneSong));
        assertThat(cards.get(trackIdOf(mateSong)).get("source").asText()).isEqualTo("LABEL_MATE");
        assertThat(cards.get(trackIdOf(koreanGenreSong)).at("/reason/genreLabel").asText()).isEqualTo(koreanGenre);
        assertThat(cards.get(trackIdOf(hangulSong)).at("/reason/genreLabel").asText()).isEqualTo(genre);
    }

    @Test
    void 국내_시드는_비슷한_아티스트가_없으면_국내_곡부터_채우고_남는_자리를_다른_곡으로_채운다() throws Exception {
        User me = user("dig-domestic-only");
        long seedItunes = IDS.incrementAndGet();
        settledSeed(seedItunes, "Indie Band");
        String genre = "Dream Pop " + seedItunes;
        songWithGenre(seedItunes, "시드 곡", genre);
        long first = songWithGenre(IDS.incrementAndGet(), "국내 곡 하나", genre);
        long second = songWithGenre(IDS.incrementAndGet(), "국내 곡 둘", genre);
        long foreign = foreignSong(IDS.incrementAndGet(), "Foreign Song", genre);
        jdbc.update("UPDATE songs SET review_count = 50, average_rating = 4.5 WHERE id = ?", foreign);

        JsonNode two = session(me, "?seed=artist:" + seedItunes + "&size=2");
        JsonNode all = session(me, "?seed=artist:" + seedItunes + "&size=20");

        assertThat(cardsByTrackId(two).keySet()).containsExactlyInAnyOrder(trackIdOf(first), trackIdOf(second));
        assertThat(cardsByTrackId(all).keySet()).containsExactlyInAnyOrder(trackIdOf(first), trackIdOf(second),
                trackIdOf(foreign));
    }

    @Test
    void 같은_장르는_선호_장르_묶음으로_찾아_KR_스토어_장르명과_기본_스토어_장르명을_함께_본다() throws Exception {
        User me = user("dig-genre-group");
        long seedItunes = IDS.incrementAndGet();
        settledSeed(seedItunes, "국내 스토어 가수");
        songWithGenre(seedItunes, "국내 스토어 곡", "재즈");
        long jazzSong = songWithGenre(IDS.incrementAndGet(), "기본 스토어 재즈 곡", "Jazz");

        JsonNode body = session(me, "?seed=artist:" + seedItunes + "&size=20");

        JsonNode card = cardsByTrackId(body).get(trackIdOf(jazzSong));
        assertThat(card).isNotNull();
        assertThat(card.get("source").asText()).isEqualTo("GENRE_CATALOG");
        assertThat(card.at("/reason/genreLabel").asText()).isEqualTo("재즈");
    }

    @Test
    void 레이블을_아직_읽지_않은_시드는_대체_카드와_함께_PREPARING이고_대표곡이_없는_이웃까지_모으게_한다() throws Exception {
        User me = user("dig-labels-pending");
        long seedItunes = IDS.incrementAndGet();
        long seed = artist(seedItunes, "처음 연 가수");
        jdbc.update("UPDATE artists SET similar_status = 'NONE', dig_status = 'FOUND' WHERE id = ?", seed);
        String genre = "Korean Rock " + seedItunes;
        songWithGenre(seedItunes, "처음 연 가수의 곡", genre);
        long genreSong = songWithGenre(IDS.incrementAndGet(), "같은 장르 곡", genre);
        long reverseArtist = artist(IDS.incrementAndGet(), "대표곡을 아직 안 모은 가수");
        link(reverseArtist, seed, 1);

        JsonNode body = session(me, "?seed=artist:" + seedItunes);

        assertThat(body.get("status").asText()).isEqualTo("PREPARING");
        assertThat(cardsByTrackId(body).keySet()).containsExactly(trackIdOf(genreSong));
        verify(digOnDemand).request(seedItunes, "처음 연 가수", List.of(reverseArtist));
    }

    @Test
    void 직접_고르기_새로운_곡은_고른_장르_곡만_모르는_아티스트에서_고르고_차트와_아는_아티스트는_뺀다() throws Exception {
        User me = user("dig-pick-new");
        User friend = user("dig-pick-friend");
        long seedItunes = IDS.incrementAndGet();
        long seedArtist = artist(seedItunes, "시드 가수");
        review(me, songWithGenre(seedItunes, "평가한 곡", "Classical"), 9, LocalDateTime.now().minusDays(3));
        long seedOther = songWithGenre(seedItunes, "시드의 다른 곡", "Classical");
        digTrack(seedArtist, seedOther, 1);
        long similarItunes = IDS.incrementAndGet();
        long similarArtist = artist(similarItunes, "비슷한 가수");
        link(seedArtist, similarArtist, 1);
        long similarOffGenre = songWithGenre(similarItunes, "다른 장르 곡", "Alternative");
        long similarInGenre = songWithGenre(similarItunes, "클래식 곡", "Classical");
        digTrack(similarArtist, similarOffGenre, 1);
        digTrack(similarArtist, similarInGenre, 2);
        long knownItunes = IDS.incrementAndGet();
        review(me, songWithGenre(knownItunes, "낮게 평가한 곡", "Pop"), 4, LocalDateTime.now().minusDays(5));
        long knownTop = songWithGenre(knownItunes, "아는 가수의 인기곡", "Classical");
        long unknownTop = songWithGenre(IDS.incrementAndGet(), "모르는 가수의 인기곡", "Classical");
        genreTop("CLASSICAL", knownTop, 1);
        genreTop("CLASSICAL", unknownTop, 2);
        follow(me, friend);
        long friendInGenre = songWithGenre(IDS.incrementAndGet(), "친구의 클래식 곡", "Classical");
        long friendOffGenre = songWithGenre(IDS.incrementAndGet(), "친구의 다른 장르 곡", "Alternative");
        review(friend, friendInGenre, 9, LocalDateTime.now().minusDays(2));
        review(friend, friendOffGenre, 9, LocalDateTime.now().minusDays(2));
        long chartInGenre = songWithGenre(IDS.incrementAndGet(), "클래식 차트 곡", "Classical");
        chart(chartInGenre);

        JsonNode body = session(me, "?genre=CLASSICAL&familiarity=NEW");

        assertThat(body.get("genre").asText()).isEqualTo("CLASSICAL");
        assertThat(body.get("familiarity").asText()).isEqualTo("NEW");
        Map<Long, JsonNode> cards = cardsByTrackId(body);
        assertThat(cards.keySet()).contains(trackIdOf(similarInGenre), trackIdOf(unknownTop), trackIdOf(friendInGenre))
                .doesNotContain(trackIdOf(similarOffGenre), trackIdOf(friendOffGenre), trackIdOf(seedOther),
                        trackIdOf(knownTop));
        assertThat(cards.get(trackIdOf(similarInGenre)).get("source").asText()).isEqualTo("SIMILAR_ARTIST");
        JsonNode top = cards.get(trackIdOf(unknownTop));
        assertThat(top.get("source").asText()).isEqualTo("GENRE_TOP");
        assertThat(top.at("/reason/genreLabel").asText()).isEqualTo("클래식");
        // 장르 곡 보충은 다른 테스트가 남긴 클래식 곡도 고를 수 있어, 출처와 아티스트·장르 조건만 확인
        body.get("cards").forEach(card -> {
            assertThat(card.get("source").asText()).isIn("SIMILAR_ARTIST", "GENRE_TOP", "FRIEND_RATING",
                    "LIST_NEIGHBOR", "GENRE_CATALOG");
            assertThat(card.at("/song/itunesArtistId").asLong()).isNotIn(seedItunes, knownItunes);
            assertThat(card.at("/song/genre").asText()).isIn("Classical", "classical", "클래식");
        });
    }

    @Test
    void 직접_고르기_친숙한_곡은_아는_아티스트의_다른_곡과_장르_차트를_쓰고_장르를_고르면_장르와_무관한_차트는_쓰지_않는다()
            throws Exception {
        User me = user("dig-pick-familiar");
        long seedItunes = IDS.incrementAndGet();
        long seedArtist = artist(seedItunes, "시드 가수");
        review(me, songWithGenre(seedItunes, "평가한 곡", "Classical"), 9, LocalDateTime.now().minusDays(3));
        long seedOther = songWithGenre(seedItunes, "시드의 다른 곡", "Classical");
        digTrack(seedArtist, seedOther, 1);
        long chartInGenre = songWithGenre(IDS.incrementAndGet(), "클래식 차트 곡", "Classical");
        long chartOffGenre = songWithGenre(IDS.incrementAndGet(), "코미디 차트 곡", "Comedy");
        chart(chartInGenre);
        chart(chartOffGenre);

        JsonNode picked = session(me, "?genre=CLASSICAL&familiarity=FAMILIAR");

        assertThat(picked.get("familiarity").asText()).isEqualTo("FAMILIAR");
        Map<Long, JsonNode> cards = cardsByTrackId(picked);
        assertThat(cards.get(trackIdOf(seedOther)).get("source").asText()).isEqualTo("KNOWN_ARTIST");
        JsonNode chart = cards.get(trackIdOf(chartInGenre));
        assertThat(chart.get("source").asText()).isEqualTo("GENRE_CHART");
        assertThat(chart.at("/reason/genreLabel").asText()).isEqualTo("클래식");
        assertThat(cards).doesNotContainKey(trackIdOf(chartOffGenre));

        JsonNode all = session(me, "?familiarity=FAMILIAR");

        assertThat(all.get("genre").isNull()).isTrue();
        assertThat(cardsByTrackId(all).get(trackIdOf(chartOffGenre)).get("source").asText()).isEqualTo("CHART");
    }

    @Test
    void 내_취향_세션은_선호_장르_인기곡에서_모르는_아티스트의_곡만_고른다() throws Exception {
        User me = user("dig-taste-top");
        jdbc.update("INSERT INTO user_preferred_genres (user_id, genre) VALUES (?, 'CLASSICAL')", me.getId());
        long knownItunes = IDS.incrementAndGet();
        review(me, songWithGenre(knownItunes, "들어 본 곡", "Classical"), 6, LocalDateTime.now().minusDays(1));
        long knownTop = songWithGenre(knownItunes, "아는 가수의 인기곡", "Classical");
        long unknownTop = songWithGenre(IDS.incrementAndGet(), "모르는 가수의 인기곡", "Classical");
        genreTop("CLASSICAL", knownTop, 1);
        genreTop("CLASSICAL", unknownTop, 2);

        Map<Long, JsonNode> cards = cardsByTrackId(session(me, ""));

        assertThat(cards.get(trackIdOf(unknownTop)).get("source").asText()).isEqualTo("GENRE_TOP");
        assertThat(cards.get(trackIdOf(unknownTop)).at("/reason/genreLabel").asText()).isEqualTo("클래식");
        assertThat(cards).doesNotContainKey(trackIdOf(knownTop));
    }

    @Test
    void 직접_고르기의_장르와_친숙도가_잘못되면_400이고_시드가_있으면_시드_세션이_우선이다() throws Exception {
        User me = user("dig-pick-invalid");
        long seedItunes = IDS.incrementAndGet();
        settledSeed(seedItunes, "시드 가수");

        request(me, "?genre=METAL").andExpect(status().isBadRequest());
        request(me, "?familiarity=OLD").andExpect(status().isBadRequest());
        JsonNode seeded = session(me, "?seed=artist:" + seedItunes + "&genre=CLASSICAL&familiarity=NEW");
        assertThat(seeded.at("/seedArtist/itunesArtistId").asLong()).isEqualTo(seedItunes);
        assertThat(seeded.get("familiarity").isNull()).isTrue();
    }

    @Test
    void 처음_보는_아티스트에서_시작하면_iTunes로_확인해_등록하고_모으기_시작한다() throws Exception {
        User me = user("dig-new-seed");
        long seedItunes = IDS.incrementAndGet();
        ItunesResultDto found = new ItunesResultDto();
        found.setWrapperType("artist");
        found.setArtistId(seedItunes);
        found.setArtistName("새 가수");
        when(itunesClient.lookupArtist(seedItunes)).thenReturn(Optional.of(found));

        JsonNode first = session(me, "?seed=artist:" + seedItunes);
        session(me, "?seed=artist:" + seedItunes);

        assertThat(first.get("status").asText()).isEqualTo("PREPARING");
        assertThat(first.at("/seedArtist/name").asText()).isEqualTo("새 가수");
        assertThat(jdbc.queryForList("SELECT name FROM artists WHERE itunes_artist_id = ?", String.class, seedItunes))
                .containsExactly("새 가수");
        verify(digOnDemand, times(2)).request(seedItunes, "새 가수", List.of());
        verify(itunesClient, times(1)).lookupArtist(seedItunes);
    }

    @Test
    void 처음_보는_아티스트를_iTunes가_확인해_주지_못하면_등록하지_않고_503이다() throws Exception {
        User me = user("dig-seed-down");
        long seedItunes = IDS.incrementAndGet();
        when(itunesClient.lookupArtist(seedItunes))
                .thenThrow(new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, "응답 없음"));

        request(me, "?seed=artist:" + seedItunes).andExpect(status().isServiceUnavailable());

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM artists WHERE itunes_artist_id = ?", Integer.class,
                seedItunes)).isZero();
    }

    @Test
    void 시드_형식과_장수가_잘못되면_400이고_iTunes에도_없는_아티스트는_404이다() throws Exception {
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

    private record SavedArtist(long artistId, long itunesArtistId, long songId) {
    }

    // 디깅에서 한 곡을 담은 아티스트. 본인 대표곡과 비슷한 아티스트는 아직 없음
    private SavedArtist savedArtist(User user, String name, int daysAgo) {
        long itunesArtistId = IDS.incrementAndGet();
        long artistId = artist(itunesArtistId, name);
        long songId = song(itunesArtistId, name + "의 담은 곡");
        feedback(user, songId, "SAVE", LocalDateTime.now().minusDays(daysAgo));
        return new SavedArtist(artistId, itunesArtistId, songId);
    }

    // 높게 평가한 아티스트 count명과, 한 명마다 대표곡이 있는 비슷한 아티스트 similarPerSeed명
    private void ratedSeeds(User user, int count, int similarPerSeed) {
        for (int index = 1; index <= count; index++) {
            long itunesArtistId = IDS.incrementAndGet();
            long artistId = artist(itunesArtistId, "평가한 가수 " + index);
            review(user, song(itunesArtistId, "평가한 곡 " + index), 9, LocalDateTime.now().minusDays(index));
            similarTracks(artistId, similarPerSeed, 1);
        }
    }

    // 시드와 firstPosition번째부터 이어진, 대표곡이 하나씩 있는 아티스트들. iTunes 곡 번호를 돌려줌
    private List<Long> similarTracks(long seedArtistId, int count, int firstPosition) {
        return IntStream.range(firstPosition, firstPosition + count).mapToObj(position -> {
            long itunesArtistId = IDS.incrementAndGet();
            long similar = foundArtist(itunesArtistId, "비슷한 가수 " + itunesArtistId);
            link(seedArtistId, similar, position);
            long songId = song(itunesArtistId, "비슷한 곡 " + itunesArtistId);
            digTrack(similar, songId, 1);
            return trackIdOf(songId);
        }).toList();
    }

    private void charts(int count) {
        for (int index = 1; index <= count; index++) {
            chartSong("차트 곡 " + index);
        }
    }

    // 팔로우한 사람이 최근에 높게 평가한, 처음 보는 아티스트의 곡
    private long friendSong(User friend, String title) {
        long songId = song(IDS.incrementAndGet(), title);
        review(friend, songId, 9, LocalDateTime.now().minusDays(3));
        return songId;
    }

    // 그 곡의 아티스트가 낸 다른 곡들을 daysAgo일 전에 하나씩 넘긴 기록
    private void skips(User user, long songId, int... daysAgo) {
        for (int days : daysAgo) {
            long skipped = song(itunesArtistOf(songId), "넘긴 곡 " + days);
            feedback(user, skipped, "SKIP", LocalDateTime.now().minusDays(days));
            jdbc.update("UPDATE dig_feedback SET source = 'SIMILAR_ARTIST' WHERE user_id = ? AND song_id = ?",
                    user.getId(), skipped);
        }
    }

    // 화면이 카드를 넘길 때 보내는 요청 그대로
    private void skipAsShown(User user, JsonNode card) {
        ObjectNode request = objectMapper.createObjectNode().put("action", "SKIP")
                .put("source", card.get("source").asText())
                .put("seedArtistId", card.at("/reason/seedArtist/itunesArtistId").asLong())
                .put("seedKind", card.at("/reason/seedKind").asText());
        try {
            mockMvc.perform(put("/api/dig/feedback/" + card.at("/song/itunesTrackId").asLong())
                    .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId()))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(request.toString())).andExpect(status().isOk());
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    // 이 시드에서 시작한 디깅에 비슷한 아티스트로 나와 판단한 기록
    private void seedFeedback(User user, long songId, String action, long seedArtistId, int daysAgo) {
        feedback(user, songId, action, LocalDateTime.now().minusDays(daysAgo));
        jdbc.update("""
                UPDATE dig_feedback SET source = 'SIMILAR_ARTIST', seed_artist_id = ?, seed_kind = 'SEED'
                WHERE user_id = ? AND song_id = ?
                """, seedArtistId, user.getId(), songId);
    }

    // 시드의 디깅에 이미 나와 대표곡을 다 판단한 비슷한 아티스트(artists.id)
    private long shownSimilar(User user, long seedArtistId, int position, String genre) {
        long itunes = IDS.incrementAndGet();
        long similar = settledSeed(itunes, "Similar Artist");
        link(seedArtistId, similar, position);
        link(similar, seedArtistId, 30);
        long songId = foreignSong(itunes, "Similar Song", genre);
        digTrack(similar, songId, 1);
        seedFeedback(user, songId, "SKIP", seedArtistId, 1);
        return similar;
    }

    // via들이 비슷하다고 꼽은 아티스트의 곡. 순위는 via마다 다섯 번째부터 차례로
    private long secondHop(String genre, long... viaArtistIds) {
        long itunes = IDS.incrementAndGet();
        long target = foundArtist(itunes, "Second Hop Artist");
        for (long via : viaArtistIds) {
            link(via, target, freePosition(via));
        }
        long songId = foreignSong(itunes, "Second Hop Song", genre);
        digTrack(target, songId, 1);
        return songId;
    }

    private int freePosition(long artistId) {
        return jdbc.queryForObject("""
                SELECT COALESCE(MAX(position) FILTER (WHERE position < 30), 4) + 1 FROM artist_similars
                WHERE artist_id = ?
                """, Integer.class, artistId);
    }

    // 그 곡의 아티스트가 낸 두 번째 대표곡
    private long secondTrack(long songId) {
        long second = song(itunesArtistOf(songId), "다른 곡 " + songId);
        digTrack(artistIdOf(trackIdOf(songId)), second, 2);
        return second;
    }

    private long artistIdOf(long itunesTrackId) {
        return jdbc.queryForObject("""
                SELECT artist.id FROM artists artist JOIN songs song ON song.itunes_artist_id = artist.itunes_artist_id
                WHERE song.itunes_track_id = ?
                """, Long.class, itunesTrackId);
    }

    private long songIdOf(long itunesTrackId) {
        return jdbc.queryForObject("SELECT id FROM songs WHERE itunes_track_id = ?", Long.class, itunesTrackId);
    }

    private long itunesArtistOf(long songId) {
        return jdbc.queryForObject("SELECT itunes_artist_id FROM songs WHERE id = ?", Long.class, songId);
    }

    private void listenLater(User user, long songId, LocalDateTime createdAt) {
        jdbc.update("INSERT INTO listen_later (user_id, song_id, created_at) VALUES (?, ?, ?)", user.getId(), songId,
                Timestamp.valueOf(createdAt));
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

    // 다른 테스트의 곡이 같은 장르로 끼어들지 않도록 장르를 테스트마다 다르게
    private long songWithGenre(long itunesArtistId, String title, String genre) {
        long id = song(itunesArtistId, title);
        jdbc.update("UPDATE songs SET genre = ? WHERE id = ?", genre, id);
        return id;
    }

    // 한글 표기가 없는 곡. 국내 판정에서 빠지게 하려고 제목·아티스트를 모두 영문으로
    private long foreignSong(long itunesArtistId, String title, String genre) {
        long id = songWithArtist(itunesArtistId, title, "Artist " + itunesArtistId);
        jdbc.update("UPDATE songs SET genre = ? WHERE id = ?", genre, id);
        return id;
    }

    // 비슷한 아티스트·대표곡·레이블을 모두 확인한 시드
    private long settledSeed(long itunesArtistId, String name) {
        long id = artist(itunesArtistId, name);
        jdbc.update("""
                UPDATE artists SET similar_status = 'FOUND', dig_status = 'FOUND', labels_checked_at = LOCALTIMESTAMP
                WHERE id = ?
                """, id);
        return id;
    }

    private long foundArtist(long itunesArtistId, String name) {
        long id = artist(itunesArtistId, name);
        jdbc.update("UPDATE artists SET dig_status = 'FOUND' WHERE id = ?", id);
        return id;
    }

    private void label(long artistId, String kind, String name) {
        jdbc.update("INSERT INTO artist_labels (artist_id, kind, name, normalized) VALUES (?, ?, ?, ?)", artistId, kind,
                name, ArtistNames.normalize(name));
    }

    // 기본 장르는 화면 이름이 없는 장르. 한글 표기라 모두 국내 아티스트로 보는데, 이름 있는 장르면 다른 테스트의 곡이
    // 담은 국내 아티스트와 같은 장르로 이어져 국내 몫에 끼어듦.
    // 곡 ID와 iTunes 곡 번호를 같게 맞추지 않으므로 trackIdOf로 읽음
    private long songWithArtist(long itunesArtistId, String title, String artistName) {
        return jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count, genre)
                VALUES (?, ?, ?, ?, 2020, 0, 0, 0, 'Worldwide') RETURNING id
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

    // 보는 사람 기준 한 줄만. 후보 쿼리는 이 방향만 읽음
    private void neighbor(User user, User neighbor, int matchPercent, String rankScore) {
        jdbc.update("""
                INSERT INTO taste_neighbors (user_id, neighbor_id, overlap_count, gap_half, match_percent, rank_score,
                                             calculated_at)
                VALUES (?, ?, 8, 1.00, ?, ?, LOCALTIMESTAMP)
                """, user.getId(), neighbor.getId(), matchPercent, new BigDecimal(rankScore));
        neighborOwners.add(user.getId());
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

    private List<Long> chartSongIds(User user, LocalDateTime skipSince) {
        return candidateRepository.findChartSongs(user.getId(), List.of(), skipSince, 100).stream()
                .map(row -> row.song().songId())
                .toList();
    }

    private void chart(long songId) {
        jdbc.update("""
                INSERT INTO chart_entries (country, chart_type, rank, song_id, fetched_at)
                VALUES ('KR', 'SONGS', ?, ?, LOCALTIMESTAMP)
                """, chartRank.incrementAndGet(), songId);
    }

    private void genreTop(String genre, long songId, int position) {
        jdbc.update("""
                INSERT INTO genre_top_tracks (genre, position, song_id, fetched_at)
                VALUES (?, ?, ?, LOCALTIMESTAMP)
                """, genre, position, songId);
    }

    private void feedback(User user, long songId, String action, LocalDateTime updatedAt) {
        jdbc.update("""
                INSERT INTO dig_feedback (user_id, song_id, action, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """, user.getId(), songId, action, Timestamp.valueOf(updatedAt), Timestamp.valueOf(updatedAt));
    }
}
