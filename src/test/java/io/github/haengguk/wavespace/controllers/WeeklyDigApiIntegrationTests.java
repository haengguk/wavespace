package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.WeeklyDigService;
import io.github.haengguk.wavespace.services.WeeklyDigService.Outcome;
import io.github.haengguk.wavespace.services.WithdrawalService;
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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 주간 디깅 묶음의 생성·조회·세션 제외·탈퇴 정리를 실제 PostgreSQL에서 확인. iTunes 미리듣기 조회만 가짜.
// 차트·장르 인기곡은 모든 사용자 공통이라 테스트마다 비움
@PostgreSqlIntegrationTest
class WeeklyDigApiIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 480);

    // 미리듣기 조회 가짜이자, 생성이 iTunes를 부르지 않는지 확인하는 용도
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
    @Autowired
    private CacheManager cacheManager;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private WithdrawalService withdrawalService;

    private final List<Long> createdUsers = new ArrayList<>();
    private final Set<Long> withoutPreview = new HashSet<>();
    private final AtomicInteger chartRank = new AtomicInteger();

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

    // 곡·사용자를 지우는 다른 통합 테스트가 이 묶음 때문에 막히지 않도록 정리
    @AfterEach
    void tearDown() {
        for (Long userId : createdUsers) {
            jdbc.update("DELETE FROM weekly_digs WHERE user_id = ?", userId);
            jdbc.update("DELETE FROM taste_neighbors WHERE user_id = ?", userId);
        }
    }

    @Test
    void 묶음을_만들면_고른_곡과_고를_당시의_근거를_저장하고_같은_주에_다시_요청해도_하나만_둔다() throws Exception {
        User me = user("weekly-me");
        Fixture fixture = tasteFixture(me);

        // 생성 자체는 DB만 씀. 미리듣기 확인은 조회 때
        assertThat(weeklyDigService.ensureCurrent(me.getId(), WeeklyDigCreatedBy.OPEN)).isEqualTo(Outcome.CREATED);
        verifyNoInteractions(itunesClient, digOnDemand);

        JsonNode body = create(me);

        assertThat(body.get("status").asText()).isEqualTo("READY");
        assertThat(body.get("reason").isNull()).isTrue();
        assertThat(body.get("weekStart").asText()).isEqualTo(weeklyDigService.currentWeekStart().toString());
        assertThat(body.get("total").asInt()).isEqualTo(7);
        assertThat(body.get("cards")).hasSize(7);
        assertThat(jdbc.queryForObject("SELECT created_by FROM weekly_digs WHERE user_id = ?", String.class,
                me.getId())).isEqualTo("OPEN");
        Map<Long, Map<String, Object>> items = itemsBySong(me);
        assertThat(items).containsOnlyKeys(fixture.similarSong(), fixture.knownSong(), fixture.friendSong(),
                fixture.listSong(), fixture.genreSongs().get(0), fixture.genreSongs().get(1),
                fixture.genreSongs().get(2));
        assertThat(items.values()).extracting(item -> ((Number) item.get("position")).intValue())
                .containsExactlyInAnyOrder(1, 2, 3, 4, 5, 6, 7);
        assertReason(items.get(fixture.similarSong()), "SIMILAR_ARTIST", fixture.seedArtist(), "RATING", 9, null,
                null, null, null);
        assertReason(items.get(fixture.knownSong()), "KNOWN_ARTIST", fixture.seedArtist(), "RATING", 9, null, null,
                null, null);
        assertReason(items.get(fixture.friendSong()), "FRIEND_RATING", null, null, 8, fixture.friend().getId(), 1,
                null, null);
        assertReason(items.get(fixture.listSong()), "LIST_NEIGHBOR", null, null, null, null, null, fixture.list(),
                null);
        for (long genreSong : fixture.genreSongs()) {
            assertReason(items.get(genreSong), "GENRE_TOP", null, null, null, null, null, null, "JAZZ");
        }

        List<Long> firstOrder = orderedSongs(me);
        JsonNode again = create(me);

        assertThat(again.get("status").asText()).isEqualTo("READY");
        assertThat(again.get("total").asInt()).isEqualTo(7);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM weekly_digs WHERE user_id = ?", Integer.class,
                me.getId())).isEqualTo(1);
        assertThat(orderedSongs(me)).isEqualTo(firstOrder);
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
        dig(me, thisWeek.minusWeeks(1), now().minusWeeks(1), lastWeekSong);
        dig(me, thisWeek.minusWeeks(4), now().minusWeeks(4), fourWeeksAgoSong);
        dig(me, thisWeek.minusWeeks(5), now().minusWeeks(5), fiveWeeksAgoSong);

        JsonNode body = create(me);

        assertThat(body.get("total").asInt()).isEqualTo(5);
        List<Long> expected = new ArrayList<>(fresh);
        expected.add(fiveWeeksAgoSong);
        assertThat(itemsBySong(me, thisWeek).keySet()).containsExactlyInAnyOrderElementsOf(expected);
    }

    @Test
    void 이번_주_친구_평가는_지난_7일_안의_평가를_가장_최근_것부터_4장까지_넣는다() throws Exception {
        User me = user("weekly-friends");
        User friend = user("weekly-friend");
        follow(me, friend);
        List<Long> recent = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            long songId = song(IDS.incrementAndGet(), "이번 주 친구 곡 " + i);
            review(friend, songId, 8, now().minusHours(5L * i + 1));
            recent.add(songId);
        }
        long older = song(IDS.incrementAndGet(), "20일 전 친구 곡");
        review(friend, older, 10, now().minusDays(20));
        for (int i = 0; i < 15; i++) {
            chartSong("차트 곡 " + i);
        }

        JsonNode body = create(me);

        assertThat(body.get("total").asInt()).isEqualTo(15);
        assertThat(friendSongs(me)).containsExactlyInAnyOrderElementsOf(recent.subList(0, 4));
    }

    @Test
    void 친구_평가는_좋아하는_장르이면서_모르는_아티스트의_곡만_넣고_모자라면_최근_90일로_넓힌다() throws Exception {
        User me = user("weekly-friend-taste");
        User friend = user("weekly-friend-taste-friend");
        follow(me, friend);
        jdbc.update("INSERT INTO user_preferred_genres (user_id, genre) VALUES (?, 'JAZZ')", me.getId());
        long liked = smoothJazz(IDS.incrementAndGet(), "이번 주에 평가한 좋아하는 장르의 곡");
        review(friend, liked, 9, now().minusDays(2));
        long likedOlder = smoothJazz(IDS.incrementAndGet(), "20일 전에 평가한 좋아하는 장르의 곡");
        review(friend, likedOlder, 9, now().minusDays(20));
        review(friend, song(IDS.incrementAndGet(), "다른 장르의 곡"), 10, now().minusDays(1));
        long knownItunes = IDS.incrementAndGet();
        review(me, song(knownItunes, "들어 본 곡"), 6, now().minusDays(1));
        review(friend, smoothJazz(knownItunes, "아는 가수의 곡"), 10, now().minusDays(1));
        for (int i = 0; i < 15; i++) {
            chartSong("차트 곡 " + i);
        }

        create(me);

        assertThat(itemsBySong(me)).hasSize(15);
        assertThat(friendSongs(me)).containsExactlyInAnyOrder(liked, likedOlder);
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

        List<Outcome> outcomes = runTogether(6,
                () -> weeklyDigService.ensureCurrent(me.getId(), WeeklyDigCreatedBy.OPEN));

        assertThat(outcomes).hasSize(6).containsOnlyOnce(Outcome.CREATED).doesNotContain(Outcome.NOT_ENOUGH);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM weekly_digs WHERE user_id = ?", Integer.class,
                me.getId())).isEqualTo(1);
        assertThat(orderedSongs(me)).hasSize(10);
    }

    @Test
    void 현재_묶음은_곡마다_상태를_계산하고_남은_곡_가운데_미리듣기가_있는_곡만_카드로_낸다() throws Exception {
        User me = user("weekly-state");
        // 90일이 지나 다시 후보가 된 곡. 묶음보다 오래된 넘기기 기록은 판단으로 치지 않음
        long oldSkip = chartSong("오래전에 넘긴 곡");
        feedback(me, oldSkip, "SKIP", now().minusDays(100));
        long saved = chartSong("담을 곡");
        long skipped = chartSong("넘길 곡");
        long reviewed = chartSong("곡 화면에서 평가할 곡");
        long ratedThenDeleted = chartSong("디깅에서 평가하고 리뷰를 지운 곡");
        long noPreview = chartSong("미리듣기 없는 곡");
        long removed = chartSong("내려간 곡");
        long remaining = chartSong("남은 곡");
        withoutPreview.add(trackIdOf(noPreview));
        assertThat(create(me).get("total").asInt()).isEqualTo(8);

        feedback(me, saved, "SAVE", now());
        feedback(me, skipped, "SKIP", now());
        review(me, reviewed, 7, now());
        feedback(me, ratedThenDeleted, "RATE", now());
        jdbc.update("UPDATE songs SET catalog_status = 'REMOVED' WHERE id = ?", removed);

        JsonNode body = current(me);

        assertThat(body.get("status").asText()).isEqualTo("READY");
        assertThat(body.get("total").asInt()).isEqualTo(8);
        assertThat(body.get("saved").asInt()).isEqualTo(1);
        assertThat(body.get("rated").asInt()).isEqualTo(2);
        assertThat(body.get("skipped").asInt()).isEqualTo(1);
        assertThat(body.get("previous").isNull()).isTrue();
        Map<Long, String> states = statesByTrackId(body);
        assertThat(states).containsExactlyInAnyOrderEntriesOf(Map.of(
                trackIdOf(oldSkip), "PENDING",
                trackIdOf(saved), "SAVED",
                trackIdOf(skipped), "SKIPPED",
                trackIdOf(reviewed), "RATED",
                trackIdOf(ratedThenDeleted), "RATED",
                trackIdOf(noPreview), "UNAVAILABLE",
                trackIdOf(removed), "UNAVAILABLE",
                trackIdOf(remaining), "PENDING"));
        // 카드는 묶음 순서 그대로
        List<Long> pendingInOrder = states.entrySet().stream()
                .filter(entry -> entry.getValue().equals("PENDING"))
                .map(Map.Entry::getKey)
                .toList();
        assertThat(cardTrackIds(body)).isEqualTo(pendingInOrder);

        JsonNode summary = summary(me);

        assertThat(summary.get("status").asText()).isEqualTo("READY");
        assertThat(summary.get("total").asInt()).isEqualTo(8);
        // 요약은 DB만 읽어 미리듣기 없는 곡·내려간 곡도 남은 곡으로 셈
        assertThat(summary.get("remaining").asInt()).isEqualTo(4);
        assertThat(summary.get("saved").asInt()).isEqualTo(1);
        assertThat(summary.get("rated").asInt()).isEqualTo(2);
    }

    // 같은 곡에 평가가 하나라 다른 판을 이미 평가했으면 카드로 다시 내지 않음
    @Test
    void 다른_판에_평가한_곡도_평가한_곡으로_센다() throws Exception {
        User me = user("weekly-version");
        long inDig = song(IDS.incrementAndGet(), "묶음에 든 판");
        long otherVersion = song(IDS.incrementAndGet(), "평가한 판");
        jdbc.update("UPDATE songs SET version_group_id = ? WHERE id IN (?, ?)", inDig, inDig, otherVersion);
        dig(me, weeklyDigService.currentWeekStart(), now().minusHours(1), inDig, song(IDS.incrementAndGet(), "남은 곡"));
        review(me, otherVersion, 8, now());

        JsonNode body = current(me);

        assertThat(statesByTrackId(body)).containsEntry(trackIdOf(inDig), "RATED");
        assertThat(cardTrackIds(body)).doesNotContain(trackIdOf(inDig));
    }

    @Test
    void 요약은_다음에_들을_곡을_묶음_순서대로_세_곡까지_담고_내려간_곡은_뺀다() throws Exception {
        User me = user("weekly-summary-next");
        long judged = song(IDS.incrementAndGet(), "이미 담은 곡");
        long removed = song(IDS.incrementAndGet(), "내려간 곡");
        long first = song(IDS.incrementAndGet(), "다음 곡");
        long second = song(IDS.incrementAndGet(), "두 번째 곡");
        long third = song(IDS.incrementAndGet(), "세 번째 곡");
        long fourth = song(IDS.incrementAndGet(), "네 번째 곡");
        dig(me, weeklyDigService.currentWeekStart(), now().minusHours(1), judged, removed, first, second, third,
                fourth);
        feedback(me, judged, "SAVE", now());
        jdbc.update("UPDATE songs SET catalog_status = 'REMOVED' WHERE id = ?", removed);
        jdbc.update("UPDATE songs SET image_url = 'https://is1-ssl.mzstatic.com/cover.jpg' WHERE id = ?", first);

        JsonNode songs = summary(me).get("songs");

        assertThat(songs.findValuesAsText("itunesTrackId")).containsExactly(String.valueOf(trackIdOf(first)),
                String.valueOf(trackIdOf(second)), String.valueOf(trackIdOf(third)));
        assertThat(songs.get(0).get("title").asText()).isEqualTo("다음 곡");
        assertThat(songs.get(0).get("artist").asText()).startsWith("가수 ");
        assertThat(songs.get(0).get("imageUrl").asText()).isEqualTo("https://is1-ssl.mzstatic.com/cover.jpg");
        verifyNoInteractions(itunesClient);
    }

    @Test
    void 다_들은_묶음의_요약은_담거나_평가한_곡을_넘긴_곡보다_먼저_담는다() throws Exception {
        User me = user("weekly-summary-done");
        long skipped = song(IDS.incrementAndGet(), "넘긴 곡");
        long saved = song(IDS.incrementAndGet(), "담은 곡");
        long rated = song(IDS.incrementAndGet(), "평가한 곡");
        dig(me, weeklyDigService.currentWeekStart(), now().minusHours(1), skipped, saved, rated);
        feedback(me, skipped, "SKIP", now());
        feedback(me, saved, "SAVE", now());
        review(me, rated, 8, now());

        JsonNode summary = summary(me);

        assertThat(summary.get("status").asText()).isEqualTo("DONE");
        assertThat(summary.get("songs").findValuesAsText("itunesTrackId")).containsExactly(
                String.valueOf(trackIdOf(saved)), String.valueOf(trackIdOf(rated)),
                String.valueOf(trackIdOf(skipped)));
    }

    @Test
    void 모두_판단하면_DONE이고_남은_곡이_없으면_iTunes를_부르지_않는다() throws Exception {
        User me = user("weekly-done");
        List<Long> songs = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            songs.add(chartSong("차트 곡 " + i));
        }
        create(me);
        songs.forEach(songId -> feedback(me, songId, "SAVE", now()));
        reset(itunesClient);

        JsonNode body = current(me);

        assertThat(body.get("status").asText()).isEqualTo("DONE");
        assertThat(body.get("cards")).isEmpty();
        assertThat(body.get("saved").asInt()).isEqualTo(5);
        assertThat(statesByTrackId(body).values()).containsOnly("SAVED");
        assertThat(summary(me).get("status").asText()).isEqualTo("DONE");
        assertThat(summary(me).get("remaining").asInt()).isZero();
        verifyNoInteractions(itunesClient);
    }

    @Test
    void 이번_주_탭에서_처음_불러온_시각만_남기고_요약_조회는_열어_본_것으로_치지_않는다() throws Exception {
        User me = user("weekly-opened");
        for (int i = 0; i < 5; i++) {
            chartSong("차트 곡 " + i);
        }
        // 배치가 만든 묶음. 탭 열기(POST)로 만들면 만들면서 바로 열어 본 것이 됨
        weeklyDigService.ensureCurrent(me.getId(), WeeklyDigCreatedBy.BATCH);
        summary(me);
        assertThat(firstOpenedAt(me)).isNull();

        current(me);
        LocalDateTime opened = firstOpenedAt(me);
        assertThat(opened).isNotNull();
        current(me);
        assertThat(firstOpenedAt(me)).isEqualTo(opened);
    }

    private LocalDateTime firstOpenedAt(User user) {
        return jdbc.queryForObject("SELECT first_opened_at FROM weekly_digs WHERE user_id = ?", LocalDateTime.class,
                user.getId());
    }

    @Test
    void 미리듣기가_없는_곡만_남으면_DONE이지만_요약은_남은_곡으로_센다() throws Exception {
        User me = user("weekly-unavailable");
        List<Long> songs = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            songs.add(chartSong("차트 곡 " + i));
        }
        long noPreview = songs.get(4);
        withoutPreview.add(trackIdOf(noPreview));
        create(me);
        songs.subList(0, 4).forEach(songId -> feedback(me, songId, "SKIP", now()));

        JsonNode body = current(me);

        assertThat(body.get("status").asText()).isEqualTo("DONE");
        assertThat(body.get("cards")).isEmpty();
        assertThat(statesByTrackId(body)).containsEntry(trackIdOf(noPreview), "UNAVAILABLE");
        assertThat(summary(me).get("status").asText()).isEqualTo("READY");
        assertThat(summary(me).get("remaining").asInt()).isEqualTo(1);
    }

    @Test
    void 홈의_준비_요청은_외부_호출_없이_묶음을_만들어_요약을_돌려주고_다시_불러도_묶음은_하나다() throws Exception {
        User me = user("weekly-prepare");
        for (int i = 0; i < 6; i++) {
            chartSong("차트 곡 " + i);
        }

        JsonNode first = prepare(me);
        JsonNode again = prepare(me);

        assertThat(first.get("status").asText()).isEqualTo("READY");
        assertThat(first.get("total").asInt()).isGreaterThanOrEqualTo(5);
        assertThat(first.get("songs")).isNotEmpty();
        assertThat(again.get("total").asInt()).isEqualTo(first.get("total").asInt());
        assertThat(summary(me).get("status").asText()).isEqualTo("READY");
        // 홈 준비로 만든 묶음은 탭 열기와 나눠 셈. 요약 조회는 열어 본 것으로 치지 않음
        assertThat(jdbc.queryForList("SELECT created_by FROM weekly_digs WHERE user_id = ?", String.class,
                me.getId())).containsExactly("HOME");
        assertThat(jdbc.queryForObject("SELECT first_opened_at FROM weekly_digs WHERE user_id = ?",
                LocalDateTime.class, me.getId())).isNull();
        verifyNoInteractions(itunesClient);
    }

    @Test
    void 후보가_모자라면_준비_요청도_묶음을_만들지_않고_NONE이다() throws Exception {
        User me = user("weekly-prepare-few");
        for (int i = 0; i < 4; i++) {
            chartSong("차트 곡 " + i);
        }

        JsonNode none = prepare(me);

        assertThat(none.get("status").asText()).isEqualTo("NONE");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM weekly_digs WHERE user_id = ?", Integer.class,
                me.getId())).isZero();
    }

    @Test
    void 아직_묶음이_없으면_조회와_요약은_NONE이다() throws Exception {
        User me = user("weekly-none");

        JsonNode body = current(me);
        JsonNode summary = summary(me);

        assertThat(body.get("status").asText()).isEqualTo("NONE");
        assertThat(body.get("reason").isNull()).isTrue();
        assertThat(body.get("cards").isNull()).isTrue();
        assertThat(summary.get("status").asText()).isEqualTo("NONE");
        assertThat(summary.get("remaining").isNull()).isTrue();
        assertThat(summary.get("songs").isNull()).isTrue();
    }

    @Test
    void 취향_이웃의_곡도_묶음에_넣고_근거의_취향_일치는_화면에_낼_때_지금_값으로_복원한다() throws Exception {
        User me = user("weekly-taste");
        tasteFixture(me);
        User close = user("weekly-taste-close");
        jdbc.update("""
                INSERT INTO taste_neighbors (user_id, neighbor_id, overlap_count, gap_half, match_percent, rank_score,
                                             calculated_at)
                VALUES (?, ?, 8, 1.00, 80, 60.00, LOCALTIMESTAMP)
                """, me.getId(), close.getId());
        long neighborSong = song(IDS.incrementAndGet(), "이웃이 아주 높게 평가한 곡");
        review(close, neighborSong, 10, now().minusDays(20));

        create(me);

        assertReason(itemsBySong(me).get(neighborSong), "TASTE_NEIGHBOR", null, null, 10, close.getId(), 1, null,
                null);
        JsonNode reason = cardsByTrackId(current(me)).get(trackIdOf(neighborSong)).get("reason");
        assertThat(reason.at("/users/0/username").asText()).isEqualTo(close.getUsername());
        assertThat(reason.at("/users/0/rating").decimalValue()).isEqualByComparingTo("5.0");
        assertThat(reason.at("/users/0/matchPercent").asInt()).isEqualTo(80);

        jdbc.update("UPDATE taste_neighbors SET match_percent = 72 WHERE user_id = ?", me.getId());
        assertThat(cardsByTrackId(current(me)).get(trackIdOf(neighborSong)).at("/reason/users/0/matchPercent")
                .asInt()).isEqualTo(72);

        // 다음 계산에서 이웃이 빠지면 사람은 남기고 퍼센트만 비움
        jdbc.update("DELETE FROM taste_neighbors WHERE user_id = ?", me.getId());
        JsonNode dropped = cardsByTrackId(current(me)).get(trackIdOf(neighborSong)).get("reason");
        assertThat(dropped.at("/users/0/username").asText()).isEqualTo(close.getUsername());
        assertThat(dropped.at("/users/0/matchPercent").isNull()).isTrue();
    }

    @Test
    void 취향_이웃이_없으면_주간_묶음의_장르_인기곡도_예전_몫만큼_들어간다() throws Exception {
        User me = user("weekly-taste-none");
        long anchor = song(IDS.incrementAndGet(), "높게 평가한 곡");
        review(me, anchor, 9, now().minusDays(2));
        long list = list(user("weekly-taste-none-curator"), "남는 자리를 채우는 리스트");
        listItem(list, anchor, 1);
        for (int position = 2; position <= 15; position++) {
            listItem(list, song(IDS.incrementAndGet(), "리스트 곡 " + position), position);
        }
        jdbc.update("INSERT INTO user_preferred_genres (user_id, genre) VALUES (?, 'JAZZ')", me.getId());
        for (int position = 1; position <= 5; position++) {
            genreTop("JAZZ", song(IDS.incrementAndGet(), "재즈 인기곡 " + position), position);
        }

        create(me);

        Map<String, Long> bySource = itemsBySong(me).values().stream()
                .collect(Collectors.groupingBy(item -> (String) item.get("source"), Collectors.counting()));
        assertThat(bySource).containsEntry("GENRE_TOP", 3L).containsEntry("LIST_NEIGHBOR", 12L).hasSize(2);
    }

    @Test
    void 묶음에는_담은_아티스트와_비슷한_아티스트가_2곡_들고_주중에_담아도_이번_주_묶음은_그대로다() throws Exception {
        User me = user("weekly-saved");
        for (int index = 1; index <= 6; index++) {
            long itunesArtistId = IDS.incrementAndGet();
            long artistId = artist(itunesArtistId, "평가한 가수 " + index);
            review(me, song(itunesArtistId, "평가한 곡 " + index), 9, now().minusDays(index));
            similarSongs(artistId, 10);
        }
        long savedItunes = IDS.incrementAndGet();
        long savedArtist = artist(savedItunes, "담은 가수");
        feedback(me, song(savedItunes, "담은 곡"), "SAVE", now().minusDays(1));
        List<Long> fromSaved = similarSongs(savedArtist, 2);

        create(me);

        Map<Long, Map<String, Object>> items = itemsBySong(me);
        assertThat(items).hasSize(15).containsKeys(fromSaved.toArray(Long[]::new));
        assertThat(items.get(fromSaved.get(0))).containsEntry("seed_kind", "DIG_SAVE")
                .containsEntry("seed_artist_id", savedArtist);

        List<Long> before = orderedSongs(me);
        long laterItunes = IDS.incrementAndGet();
        long laterArtist = artist(laterItunes, "주중에 담은 가수");
        similarSongs(laterArtist, 2);
        feedback(me, song(laterItunes, "주중에 담은 곡"), "SAVE", now());
        create(me);

        assertThat(orderedSongs(me)).isEqualTo(before);
    }

    @Test
    void 거듭_넘긴_아티스트는_이번_주_친구_평가여도_빠지고_묶음이_모자랄_때만_들어간다() throws Exception {
        User me = user("weekly-rest");
        User friend = user("weekly-rest-friend");
        follow(me, friend);
        long restingItunes = IDS.incrementAndGet();
        long resting = song(restingItunes, "거듭 넘긴 가수의 곡");
        review(friend, resting, 10, now().minusHours(1));
        for (int days : List.of(12, 6)) {
            long skipped = song(restingItunes, "넘긴 곡 " + days);
            feedback(me, skipped, "SKIP", now().minusDays(days));
            jdbc.update("UPDATE dig_feedback SET source = 'FRIEND_RATING' WHERE user_id = ? AND song_id = ?",
                    me.getId(), skipped);
        }
        for (int i = 0; i < 14; i++) {
            chartSong("차트 곡 " + i);
        }

        create(me);
        assertThat(itemsBySong(me)).hasSize(15).containsKey(resting);

        jdbc.update("DELETE FROM weekly_digs WHERE user_id = ?", me.getId());
        chartSong("자리를 채우는 차트 곡");
        create(me);
        assertThat(itemsBySong(me)).hasSize(15).doesNotContainKey(resting);
    }

    @Test
    void 카드_근거는_지금_이름으로_복원하고_탈퇴한_사람과_비공개가_된_리스트는_비운다() throws Exception {
        User me = user("weekly-reason");
        Fixture fixture = tasteFixture(me);
        create(me);

        Map<Long, JsonNode> cards = cardsByTrackId(current(me));
        JsonNode similar = cards.get(trackIdOf(fixture.similarSong())).get("reason");
        assertThat(similar.at("/seedArtist/name").asText()).isEqualTo("시드 가수");
        assertThat(similar.get("seedKind").asText()).isEqualTo("RATING");
        assertThat(similar.get("rating").decimalValue()).isEqualByComparingTo("4.5");
        JsonNode friend = cards.get(trackIdOf(fixture.friendSong())).get("reason");
        assertThat(friend.at("/users/0/id").asLong()).isEqualTo(fixture.friend().getId());
        assertThat(friend.at("/users/0/username").asText()).isEqualTo(fixture.friend().getUsername());
        assertThat(friend.at("/users/0/rating").decimalValue()).isEqualByComparingTo("4.0");
        assertThat(friend.get("totalUserCount").asInt()).isEqualTo(1);
        assertThat(cards.get(trackIdOf(fixture.listSong())).at("/reason/list/title").asText()).isEqualTo("새벽 산책");
        assertThat(cards.get(trackIdOf(fixture.genreSongs().get(0))).at("/reason/genreLabel").asText())
                .isEqualTo("재즈");

        String renamed = "renamed-" + IDS.incrementAndGet();
        jdbc.update("UPDATE users SET username = ? WHERE id = ?", renamed, fixture.friend().getId());
        jdbc.update("UPDATE artists SET name = '이름 바뀐 시드' WHERE id = ?", fixture.seedArtist());
        cards = cardsByTrackId(current(me));

        assertThat(cards.get(trackIdOf(fixture.friendSong())).at("/reason/users/0/username").asText())
                .isEqualTo(renamed);
        assertThat(cards.get(trackIdOf(fixture.similarSong())).at("/reason/seedArtist/name").asText())
                .isEqualTo("이름 바뀐 시드");

        jdbc.update("UPDATE users SET deleted_at = LOCALTIMESTAMP WHERE id = ?", fixture.friend().getId());
        jdbc.update("UPDATE lists SET is_private = TRUE WHERE id = ?", fixture.list());
        cards = cardsByTrackId(current(me));

        JsonNode emptied = cards.get(trackIdOf(fixture.friendSong()));
        assertThat(emptied.get("source").asText()).isEqualTo("FRIEND_RATING");
        assertThat(emptied.at("/reason/users")).isEmpty();
        assertThat(emptied.at("/reason/totalUserCount").asInt()).isZero();
        assertThat(cards.get(trackIdOf(fixture.listSong())).at("/reason/list").isNull()).isTrue();
    }

    @Test
    void 지난주_묶음의_곡_수와_담은_곡_평가한_곡_수를_함께_돌려준다() throws Exception {
        User me = user("weekly-previous");
        LocalDate lastWeek = weeklyDigService.currentWeekStart().minusWeeks(1);
        long savedLastWeek = song(IDS.incrementAndGet(), "지난주에 담은 곡");
        long ratedLastWeek = song(IDS.incrementAndGet(), "지난주에 평가한 곡");
        long leftLastWeek = song(IDS.incrementAndGet(), "지난주에 남긴 곡");
        dig(me, lastWeek, now().minusDays(7), savedLastWeek, ratedLastWeek, leftLastWeek);
        feedback(me, savedLastWeek, "SAVE", now().minusDays(6));
        review(me, ratedLastWeek, 8, now().minusDays(5));
        for (int i = 0; i < 5; i++) {
            chartSong("차트 곡 " + i);
        }

        JsonNode previous = create(me).get("previous");

        assertThat(previous.get("weekStart").asText()).isEqualTo(lastWeek.toString());
        assertThat(previous.get("total").asInt()).isEqualTo(3);
        assertThat(previous.get("saved").asInt()).isEqualTo(1);
        assertThat(previous.get("rated").asInt()).isEqualTo(1);
    }

    @Test
    void 이번_주_묶음의_곡은_디깅_세션에_나오지_않고_지난주_묶음의_곡은_다시_나온다() throws Exception {
        User me = user("weekly-session");
        LocalDate thisWeek = weeklyDigService.currentWeekStart();
        long thisWeekSong = chartSong("이번 주 묶음 곡");
        long lastWeekSong = chartSong("지난주 묶음 곡");
        long otherSong = chartSong("다른 차트 곡");
        dig(me, thisWeek, now(), thisWeekSong);
        dig(me, thisWeek.minusWeeks(1), now().minusDays(7), lastWeekSong);

        String body = mockMvc.perform(get("/api/dig/session")
                        .header("Authorization", "Bearer " + jwtUtil.createJwtToken(me.getId())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(cardTrackIds(objectMapper.readTree(body)))
                .containsExactlyInAnyOrder(trackIdOf(lastWeekSong), trackIdOf(otherSong));
    }

    @Test
    void 탈퇴하면_내_묶음은_지워지고_남의_묶음_근거에서는_빠진다() throws Exception {
        User leaver = userRepository.save(new User("weekly-leaver-" + IDS.incrementAndGet(),
                passwordEncoder.encode("password-1")));
        createdUsers.add(leaver.getId());
        User me = user("weekly-follower");
        follow(me, leaver);
        long recommended = song(IDS.incrementAndGet(), "탈퇴할 친구가 평가한 곡");
        review(leaver, recommended, 9, now().minusDays(1));
        for (int i = 0; i < 5; i++) {
            chartSong("차트 곡 " + i);
        }
        create(me);
        create(leaver);

        withdrawalService.withdraw(leaver.getId(), "password-1");

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM weekly_digs WHERE user_id = ?", Integer.class,
                leaver.getId())).isZero();
        Map<String, Object> item = itemsBySong(me).get(recommended);
        assertThat(item).containsEntry("source", "FRIEND_RATING").containsEntry("via_user_id", null);
        assertThat(intOrNull(item.get("rating_half"))).isEqualTo(9);
        JsonNode card = cardsByTrackId(current(me)).get(trackIdOf(recommended));
        assertThat(card.at("/reason/users")).isEmpty();
    }

    private JsonNode create(User user) throws Exception {
        String body = mockMvc.perform(post("/api/dig/weekly")
                        .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }

    private JsonNode prepare(User user) throws Exception {
        String body = mockMvc.perform(post("/api/dig/weekly/prepare")
                        .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }

    private JsonNode current(User user) throws Exception {
        return getJson("/api/dig/weekly/current", user);
    }

    private JsonNode summary(User user) throws Exception {
        return getJson("/api/dig/weekly/summary", user);
    }

    private JsonNode getJson(String path, User user) throws Exception {
        String body = mockMvc.perform(get(path)
                        .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId())))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }

    // 응답 순서(묶음 순서) 유지
    private static Map<Long, String> statesByTrackId(JsonNode body) {
        Map<Long, String> states = new LinkedHashMap<>();
        body.get("items").forEach(item -> states.put(item.at("/song/itunesTrackId").asLong(),
                item.get("state").asText()));
        return states;
    }

    private static List<Long> cardTrackIds(JsonNode body) {
        List<Long> ids = new ArrayList<>();
        body.get("cards").forEach(card -> ids.add(card.at("/song/itunesTrackId").asLong()));
        return ids;
    }

    private static Map<Long, JsonNode> cardsByTrackId(JsonNode body) {
        Map<Long, JsonNode> cards = new HashMap<>();
        body.get("cards").forEach(card -> cards.put(card.at("/song/itunesTrackId").asLong(), card));
        return cards;
    }

    private Map<Long, Map<String, Object>> itemsBySong(User user) {
        return itemsBySong(user, weeklyDigService.currentWeekStart());
    }

    private List<Long> friendSongs(User user) {
        return itemsBySong(user).entrySet().stream()
                .filter(item -> "FRIEND_RATING".equals(item.getValue().get("source")))
                .map(Map.Entry::getKey)
                .toList();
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
                VALUES (?, ?, ?, ?, 2020, 0, 0, 0, 'Worldwide') RETURNING id
                """, Long.class, IDS.incrementAndGet(), title, "가수 " + itunesArtistId, itunesArtistId);
    }

    // 재즈의 하위 장르. 다른 테스트가 쓰는 장르 이름과 겹치지 않는 표기
    private long smoothJazz(long itunesArtistId, String title) {
        long id = song(itunesArtistId, title);
        jdbc.update("UPDATE songs SET genre = 'Smooth Jazz' WHERE id = ?", id);
        return id;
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
        link(seedArtistId, similarArtistId, 1);
    }

    private void link(long seedArtistId, long similarArtistId, int position) {
        jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score, similar_artist_id)
                VALUES (?, ?, ?, '비슷한 가수', 50, ?)
                """, seedArtistId, position, "mbid-" + similarArtistId, similarArtistId);
    }

    // 시드와 이어진, 대표곡이 하나씩 있는 아티스트들의 곡
    private List<Long> similarSongs(long seedArtistId, int count) {
        List<Long> songs = new ArrayList<>();
        for (int position = 1; position <= count; position++) {
            long itunesArtistId = IDS.incrementAndGet();
            long similar = artist(itunesArtistId, "비슷한 가수 " + itunesArtistId);
            link(seedArtistId, similar, position);
            long songId = song(itunesArtistId, "비슷한 곡 " + itunesArtistId);
            digTrack(similar, songId, 1);
            songs.add(songId);
        }
        return songs;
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

    private void dig(User user, LocalDate weekStart, LocalDateTime createdAt, long... songIds) {
        long digId = jdbc.queryForObject("""
                INSERT INTO weekly_digs (user_id, week_start, created_by, created_at)
                VALUES (?, ?, 'BATCH', ?) RETURNING id
                """, Long.class, user.getId(), Date.valueOf(weekStart), Timestamp.valueOf(createdAt));
        for (int i = 0; i < songIds.length; i++) {
            jdbc.update("INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source) "
                    + "VALUES (?, ?, ?, 'CHART')", digId, i + 1, songIds[i]);
        }
    }

    private void feedback(User user, long songId, String action, LocalDateTime updatedAt) {
        jdbc.update("""
                INSERT INTO dig_feedback (user_id, song_id, action, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """, user.getId(), songId, action, Timestamp.valueOf(updatedAt), Timestamp.valueOf(updatedAt));
    }

    private long trackIdOf(long songId) {
        return jdbc.queryForObject("SELECT itunes_track_id FROM songs WHERE id = ?", Long.class, songId);
    }

    // 내 취향 소스가 하나씩 다 있는 상태. 비슷한 아티스트 1, 아는 아티스트 1, 이번 주 친구 평가 1, 리스트 이웃 1, 재즈 인기곡 3
    private Fixture tasteFixture(User me) {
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
        long friendSong = smoothJazz(IDS.incrementAndGet(), "친구가 이번 주에 평가한 곡");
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
        return new Fixture(seedArtist, similarSong, knownSong, friend, friendSong, list, listSong, genreSongs);
    }

    private record Fixture(long seedArtist, long similarSong, long knownSong, User friend, long friendSong, long list,
            long listSong, List<Long> genreSongs) {
    }
}
