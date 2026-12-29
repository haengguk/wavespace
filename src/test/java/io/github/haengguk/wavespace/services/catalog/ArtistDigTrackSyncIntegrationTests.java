package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigPoolRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.services.jobs.JobOutcome;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.ResourceAccessException;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// iTunes·사진·비슷한 아티스트 수집은 가짜로 두고 대표곡 선정, 수집 사슬, 실행 기록, 리뷰 저장 뒤 요청을 확인
@PostgreSqlIntegrationTest
class ArtistDigTrackSyncIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 700);
    private static final String KR = "KR";
    // application-postgresql-test.properties의 app.dig.pool.background-interval
    private static final Duration BACKGROUND_INTERVAL = Duration.ofMillis(10);

    @MockitoBean
    private ItunesClient itunesClient;
    @MockitoBean
    private ArtistImageSyncService imageSync;
    @MockitoBean
    private ArtistSimilarSyncService similarSync;
    @MockitoBean
    private MusicSearchService musicSearchService;
    @MockitoBean
    private ArtistDigTrackOnDemandService digOnDemand;
    @MockitoBean
    private AppleGenreFeedClient genreFeedClient;
    @MockitoSpyBean(name = CatalogConfig.ITUNES_BATCH_CALLER)
    private ThrottledCaller itunesCaller;

    @Autowired
    private ArtistDigTrackSyncService syncService;
    @Autowired
    private DigPoolRepository poolRepository;
    @Autowired
    private ArtistRegistrar registrar;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JobRunRecorder recorder;
    @Autowired
    private JobRunners runners;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private NamedParameterJdbcTemplate namedJdbc;

    private final Map<Long, List<ItunesResultDto>> defaultStore = new HashMap<>();
    private final Map<Long, List<ItunesResultDto>> krStore = new HashMap<>();
    private final Map<Long, List<ItunesResultDto>> defaultAlbums = new HashMap<>();
    private final Map<Long, List<ItunesResultDto>> krAlbums = new HashMap<>();
    private final List<Long> itunesArtistIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        reset(itunesClient, imageSync, similarSync, musicSearchService, digOnDemand, genreFeedClient);
        // 앞 테스트의 예약 실행이 남으면 같은 예약으로 보아 건너뜀
        jdbc.update("DELETE FROM job_runs WHERE job = 'DIG_POOL_SYNC'");
        when(itunesClient.lookupArtistTopTracks(anyList(), any())).thenAnswer(invocation -> {
            List<Long> ids = invocation.getArgument(0);
            Map<Long, List<ItunesResultDto>> store = KR.equals(invocation.getArgument(1)) ? krStore : defaultStore;
            List<ItunesResultDto> results = new ArrayList<>();
            for (Long id : ids) {
                results.add(artistEntry(id));
                results.addAll(store.getOrDefault(id, List.of()));
            }
            return results;
        });
        when(itunesClient.lookupRecentAlbums(anyList(), any())).thenAnswer(invocation -> {
            List<Long> ids = invocation.getArgument(0);
            Map<Long, List<ItunesResultDto>> store = KR.equals(invocation.getArgument(1)) ? krAlbums : defaultAlbums;
            List<ItunesResultDto> results = new ArrayList<>();
            for (Long id : ids) {
                results.add(artistEntry(id));
                results.addAll(store.getOrDefault(id, List.of()));
            }
            return results;
        });
    }

    @AfterEach
    void tearDown() {
        if (!itunesArtistIds.isEmpty()) {
            namedJdbc.update("""
                    DELETE FROM dig_feedback
                    WHERE song_id IN (SELECT id FROM songs WHERE itunes_artist_id IN (:ids))
                    """, Map.of("ids", itunesArtistIds));
            namedJdbc.update("DELETE FROM artists WHERE itunes_artist_id IN (:ids)", Map.of("ids", itunesArtistIds));
        }
    }

    @Test
    void 대표곡은_응답_순서대로_미리듣기_있는_곡만_판본을_묶어_10곡까지_담고_기존_곡은_덮어쓰지_않는다() {
        long seed = registered("시드 가수");
        List<ItunesResultDto> tracks = new ArrayList<>();
        long first = IDS.incrementAndGet();
        tracks.add(track(seed, first, "Opening"));
        ItunesResultDto video = track(seed, IDS.incrementAndGet(), "Opening Video");
        video.setKind("music-video");
        tracks.add(video);
        ItunesResultDto silent = track(seed, IDS.incrementAndGet(), "No Preview");
        silent.setPreviewUrl(null);
        tracks.add(silent);
        // 같은 곡이 컴필레이션에 한 번 더 실려 옴. 정규 음반 판본이 첫 자리를 유지
        ItunesResultDto compilation = track(seed, IDS.incrementAndGet(), "Opening");
        compilation.setCollectionArtistName("Various Artists");
        tracks.add(compilation);
        List<Long> expected = new ArrayList<>(List.of(first));
        for (int i = 2; i <= 12; i++) {
            long trackId = IDS.incrementAndGet();
            tracks.add(track(seed, trackId, "Song " + i));
            if (expected.size() < 10) {
                expected.add(trackId);
            }
        }
        defaultStore.put(seed, tracks);
        long existing = expected.get(2);
        jdbc.update("""
                INSERT INTO songs (itunes_track_id, title, artist, release_year, like_count, average_rating, review_count)
                VALUES (?, '기존 제목', '기존 가수', 2001, 5, 4.5, 2)
                """, existing);

        syncService.collectForSeed(seed, "시드 가수");

        assertThat(digTrackIds(seed)).containsExactlyElementsOf(expected);
        assertThat(jdbc.queryForList("""
                SELECT track.position FROM artist_dig_tracks track JOIN artists artist ON artist.id = track.artist_id
                WHERE artist.itunes_artist_id = ? ORDER BY track.position
                """, Integer.class, seed)).containsExactly(1, 2, 3, 4, 5, 6, 7, 8, 9, 10);
        Map<String, Object> kept = jdbc.queryForMap(
                "SELECT title, like_count, review_count FROM songs WHERE itunes_track_id = ?", existing);
        assertThat(kept).containsEntry("title", "기존 제목").containsEntry("like_count", 5)
                .containsEntry("review_count", 2);
        Artist artist = artistRepository.findByItunesArtistId(seed).orElseThrow();
        assertThat(artist.getDigStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(artist.getDigCheckedAt()).isNotNull();
        verify(itunesClient, never()).lookupArtistTopTracks(anyList(), eq(KR));
    }

    @Test
    void 연결된_비슷한_아티스트는_기본_스토어에_곡이_없으면_KR로_보완하고_끝내_없으면_NONE이다() {
        long seed = registered("시드 가수");
        long krOnly = registered("국내 가수");
        long nowhere = registered("곡 없는 가수");
        jdbc.update("UPDATE artists SET dig_status = 'FOUND', dig_checked_at = LOCALTIMESTAMP WHERE itunes_artist_id = ?",
                seed);
        link(seed, krOnly, 1);
        link(seed, nowhere, 2);
        long krTrack = IDS.incrementAndGet();
        krStore.put(krOnly, List.of(track(krOnly, krTrack, "국내 곡")));

        syncService.collectForSeed(seed, "시드 가수");

        verify(itunesClient, never()).lookupArtistTopTracks(eq(List.of(seed)), any());
        verify(itunesClient).lookupArtistTopTracks(List.of(krOnly, nowhere), null);
        verify(itunesClient).lookupArtistTopTracks(List.of(krOnly, nowhere), KR);
        assertThat(digTrackIds(krOnly)).containsExactly(krTrack);
        assertThat(digTrackIds(nowhere)).isEmpty();
        assertThat(artistRepository.findByItunesArtistId(krOnly).orElseThrow().getDigStatus())
                .isEqualTo(ArtistImageStatus.FOUND);
        assertThat(artistRepository.findByItunesArtistId(nowhere).orElseThrow().getDigStatus())
                .isEqualTo(ArtistImageStatus.NONE);
    }

    @Test
    void 새벽_배치는_높게_평가하거나_나중에_듣기나_디깅에서_담은_아티스트를_시드로_등록하고_사슬을_이어_대표곡을_모은다() {
        User user = userRepository.save(new User("dig-seed-" + IDS.incrementAndGet(), "encoded"));
        long rated = newItunesArtistId();
        long saved = newItunesArtistId();
        long digSaved = newItunesArtistId();
        long digSkipped = newItunesArtistId();
        long lowRated = newItunesArtistId();
        long stale = newItunesArtistId();
        review(user, song(rated, "높게 평가한 가수"), 9, LocalDateTime.now());
        listenLaterAlbum(user, album(saved, "담아 둔 가수"));
        digFeedback(user, song(digSaved, "디깅에서 담은 가수"), "SAVE");
        digFeedback(user, song(digSkipped, "디깅에서 넘긴 가수"), "SKIP");
        review(user, song(lowRated, "낮게 평가한 가수"), 6, LocalDateTime.now());
        review(user, song(stale, "예전에 평가한 가수"), 10, LocalDateTime.now().minusDays(40));
        defaultStore.put(rated, List.of(track(rated, IDS.incrementAndGet(), "A"), track(rated, IDS.incrementAndGet(), "B"),
                track(rated, IDS.incrementAndGet(), "C")));
        defaultStore.put(saved, List.of(track(saved, IDS.incrementAndGet(), "D"), track(saved, IDS.incrementAndGet(), "E")));
        defaultStore.put(digSaved, List.of(track(digSaved, IDS.incrementAndGet(), "F")));
        when(imageSync.canCollect()).thenReturn(true);
        when(imageSync.needsCollection(any())).thenReturn(true);
        when(similarSync.needsCollection(argThat(artist -> artist != null && artist.getItunesArtistId() == rated),
                any())).thenReturn(true);

        JobOutcome outcome = recorder.run(Job.DIG_POOL_SYNC, JobTrigger.SCHEDULE, null,
                runners.body(Job.DIG_POOL_SYNC));

        assertThat(outcome.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        // 장르 피드는 가짜라 빈 목록. 기존 목록 유지로 끝나도 실행은 성공
        assertThat(outcome.summary()).contains("장르 인기곡 0개 장르 0곡");
        Artist ratedArtist = artistRepository.findByItunesArtistId(rated).orElseThrow();
        Artist savedArtist = artistRepository.findByItunesArtistId(saved).orElseThrow();
        Artist digSavedArtist = artistRepository.findByItunesArtistId(digSaved).orElseThrow();
        assertThat(artistRepository.findByItunesArtistId(digSkipped)).isEmpty();
        assertThat(artistRepository.findByItunesArtistId(lowRated)).isEmpty();
        assertThat(artistRepository.findByItunesArtistId(stale)).isEmpty();
        verify(imageSync).syncArtist(ratedArtist.getId());
        verify(imageSync).syncArtist(savedArtist.getId());
        verify(similarSync).syncArtist(eq(ratedArtist.getId()), any());
        verify(similarSync, never()).syncArtist(eq(savedArtist.getId()), any());
        assertThat(digTrackIds(rated)).hasSize(3);
        assertThat(digTrackIds(saved)).hasSize(2);
        verify(imageSync).syncArtist(digSavedArtist.getId());
        assertThat(digTrackIds(digSaved)).hasSize(1);
        Map<String, Object> run = jdbc.queryForMap("""
                SELECT status, (result ->> 'tracks')::int AS tracks, (result ->> 'registered')::int AS registered
                FROM job_runs WHERE job = 'DIG_POOL_SYNC' ORDER BY id DESC LIMIT 1
                """);
        assertThat(run.get("status")).isEqualTo("SUCCEEDED");
        assertThat((Integer) run.get("tracks")).isGreaterThanOrEqualTo(6);
        assertThat((Integer) run.get("registered")).isGreaterThanOrEqualTo(3);
    }

    @Test
    void 이어진_30명까지_모으되_앞의_10명을_먼저_보고_화면에서_부른_수집은_10명에서_멈춘다() {
        long seed = registered("연결 많은 가수");
        List<Long> linked = new ArrayList<>();
        for (int position = 1; position <= 14; position++) {
            long similar = registered("이어진 가수 " + position);
            link(seed, similar, position);
            linked.add(similar);
        }
        collectedAt(seed, "2026-12-01");
        // 앞쪽에서 이미 한 번 본 아티스트도 처음 보는 뒤쪽 아티스트보다 먼저
        jdbc.update("UPDATE artists SET dig_status = 'NONE', dig_checked_at = DATE '2026-01-01' WHERE itunes_artist_id = ?",
                linked.get(9));
        List<Long> expected = new ArrayList<>(linked.subList(0, 9));
        expected.add(linked.get(9));
        expected.addAll(linked.subList(10, 13));

        assertThat(poolRepository.findDueArtistIds(List.of(artistId(seed)), 10, 13,
                LocalDateTime.of(2026, 11, 20, 0, 0), LocalDateTime.of(2026, 11, 20, 0, 0), 60))
                .containsExactlyElementsOf(expected.stream().map(this::artistId).toList());

        syncService.collectForSeed(seed, "연결 많은 가수");
        verify(itunesClient).lookupArtistTopTracks(expected.subList(0, 10), null);
        syncService.collectForSeed(seed, "연결 많은 가수");
        verify(itunesClient, times(1)).lookupArtistTopTracks(anyList(), isNull());

        syncService.collectInBackground(seed, "연결 많은 가수", () -> false);
        verify(itunesClient).lookupArtistTopTracks(linked.subList(10, 14), null);
    }

    @Test
    void 대표곡은_서로_꼽는_아티스트부터_모으고_시드만_꼽은_아티스트는_마지막이다() {
        long seed = registered("기준 가수");
        long popular = registered("누구나 듣는 가수");
        long unknown = registered("목록을 아직 모르는 가수");
        long mutual = registered("서로 꼽는 가수");
        link(seed, popular, 1);
        link(seed, unknown, 2);
        link(seed, mutual, 3);
        link(mutual, seed, 5);
        link(popular, mutual, 1);
        jdbc.update("UPDATE artists SET similar_status = 'FOUND' WHERE itunes_artist_id IN (?, ?, ?)", seed, popular,
                mutual);
        collectedAt(seed, "2026-12-01");

        assertThat(poolRepository.findDueArtistIds(List.of(artistId(seed)), 1, 2,
                LocalDateTime.of(2026, 11, 20, 0, 0), LocalDateTime.of(2026, 11, 20, 0, 0), 60))
                .containsExactly(artistId(mutual), artistId(unknown));
        assertThat(poolRepository.findDueArtistIds(List.of(artistId(seed)), 2, 3,
                LocalDateTime.of(2026, 11, 20, 0, 0), LocalDateTime.of(2026, 11, 20, 0, 0), 60))
                .endsWith(artistId(popular)).hasSize(3);
    }

    @Test
    void 대표곡을_모을_때_앨범_저작권_표기에서_레이블과_유통사를_읽고_대체_출처_이웃의_대표곡도_모은다() {
        long seed = registered("레이블 가수");
        long neighbor = registered("이웃 가수");
        defaultStore.put(seed, List.of(track(seed, IDS.incrementAndGet(), "시드 곡")));
        long neighborTrack = IDS.incrementAndGet();
        defaultStore.put(neighbor, List.of(track(neighbor, neighborTrack, "이웃 곡")));
        defaultAlbums.put(seed, List.of(collection(seed, "℗ 2021 작은 레이블, under license to POCLANOS"),
                collection(seed, "℗ 2019 레이블 가수"), collection(seed, null)));
        krAlbums.put(neighbor, List.of(collection(neighbor, "℗ 2020 Other Label")));
        long neighborId = artistRepository.findByItunesArtistId(neighbor).orElseThrow().getId();

        syncService.collectForSeed(seed, "레이블 가수", List.of(neighborId));

        assertThat(labels(seed)).containsExactly("LABEL:작은 레이블", "DISTRIBUTOR:POCLANOS");
        assertThat(labels(neighbor)).containsExactly("LABEL:Other Label");
        assertThat(artistRepository.findByItunesArtistId(seed).orElseThrow().getLabelsCheckedAt()).isNotNull();
        assertThat(digTrackIds(neighbor)).containsExactly(neighborTrack);
        verify(itunesClient, never()).lookupRecentAlbums(List.of(seed), KR);
        verify(itunesClient).lookupRecentAlbums(List.of(neighbor), KR);
    }

    @Test
    void 첫_카드_준비는_처음_보는_시드의_대표곡만_모으고_나머지는_앞줄이_이어_간다() {
        long seed = newItunesArtistId();
        defaultStore.put(seed, List.of(track(seed, IDS.incrementAndGet(), "시드 곡")));

        syncService.collectFirstTracks(seed, "처음 본 가수");

        assertThat(digTrackIds(seed)).hasSize(1);
        assertThat(artistRepository.findByItunesArtistId(seed).orElseThrow().getLabelsCheckedAt()).isNull();
        verify(itunesClient, never()).lookupRecentAlbums(anyList(), any());
        verify(similarSync, never()).syncArtist(any(), any());

        // 대표곡이 있으면 다시 부르지 않고, 앞줄은 남은 레이블부터
        syncService.collectFirstTracks(seed, "처음 본 가수");
        syncService.collectForSeed(seed, "처음 본 가수");
        verify(itunesClient, times(1)).lookupArtistTopTracks(anyList(), any());
        verify(itunesClient).lookupRecentAlbums(List.of(seed), null);
    }

    @Test
    void 첫_카드_준비에서_응답에_빠진_아티스트는_기록하지_않고_앞줄에_맡긴다() {
        long seed = registered("응답에 없는 가수");
        when(itunesClient.lookupArtistTopTracks(anyList(), any())).thenReturn(List.of());

        syncService.collectFirstTracks(seed, "응답에 없는 가수");

        Artist artist = artistRepository.findByItunesArtistId(seed).orElseThrow();
        assertThat(artist.getDigStatus()).isEqualTo(ArtistImageStatus.PENDING);
        assertThat(artist.getDigCheckedAt()).isNull();
    }

    @Test
    void 뒷줄_수집은_넓은_간격으로_대표곡만_모으고_레이블은_읽지_않는다() {
        long seed = registered("뒷줄 가수");
        long linked = registered("이어진 가수");
        link(seed, linked, 1);
        defaultStore.put(seed, List.of(track(seed, IDS.incrementAndGet(), "시드 곡")));
        defaultStore.put(linked, List.of(track(linked, IDS.incrementAndGet(), "이어진 곡")));
        when(similarSync.needsCollection(any(), any())).thenReturn(true);

        assertThat(syncService.collectInBackground(seed, "뒷줄 가수", () -> false)).isFalse();

        assertThat(digTrackIds(seed)).hasSize(1);
        assertThat(digTrackIds(linked)).hasSize(1);
        verify(itunesClient, never()).lookupRecentAlbums(anyList(), any());
        assertThat(artistRepository.findByItunesArtistId(seed).orElseThrow().getLabelsCheckedAt()).isNull();
        assertThat(intervalsGivenToItunes()).hasSize(2).containsOnly(BACKGROUND_INTERVAL);
        // 새 아티스트 등록이 있는 비슷한 아티스트 연결에도 같은 간격을 넘김
        assertThat(intervalGivenToSimilarSync(seed).get()).isEqualTo(BACKGROUND_INTERVAL);

        // 화면에서 열면 남겨 둔 레이블만 마저 읽음
        syncService.collectForSeed(seed, "뒷줄 가수");
        verify(itunesClient).lookupRecentAlbums(List.of(seed), null);
        verify(itunesClient, times(1)).lookupArtistTopTracks(List.of(seed), null);
        assertThat(artistRepository.findByItunesArtistId(seed).orElseThrow().getLabelsCheckedAt()).isNotNull();
    }

    @Test
    void 뒷줄_수집은_비슷한_아티스트_연결_앞뒤에서_앞줄에_비켜_주고_다시_부르면_이어_간다() {
        long seed = registered("비켜 줄 가수");
        long linked = registered("이어진 가수");
        link(seed, linked, 1);
        defaultStore.put(seed, List.of(track(seed, IDS.incrementAndGet(), "시드 곡")));
        defaultStore.put(linked, List.of(track(linked, IDS.incrementAndGet(), "이어진 곡")));
        when(similarSync.needsCollection(any(), any())).thenReturn(true);
        Long seedId = artistRepository.findByItunesArtistId(seed).orElseThrow().getId();

        // 연결 앞에서 멈춤. 앞줄이 기다리는 동안의 호출은 기본 간격
        assertThat(syncService.collectInBackground(seed, "비켜 줄 가수", () -> true)).isTrue();
        assertThat(digTrackIds(seed)).hasSize(1);
        assertThat(intervalsGivenToItunes()).containsExactly(Duration.ZERO);
        verify(similarSync, never()).syncArtist(eq(seedId), any());

        // 연결하는 사이 앞줄이 와서 연결 뒤에서 멈춤
        AtomicBoolean frontWaiting = new AtomicBoolean();
        when(similarSync.syncArtist(eq(seedId), any())).thenAnswer(invocation -> {
            frontWaiting.set(true);
            return true;
        });
        assertThat(syncService.collectInBackground(seed, "비켜 줄 가수", frontWaiting::get)).isTrue();
        assertThat(intervalGivenToSimilarSync(seed).get()).isEqualTo(Duration.ZERO);
        assertThat(digTrackIds(linked)).isEmpty();

        when(similarSync.needsCollection(any(), any())).thenReturn(false);
        assertThat(syncService.collectInBackground(seed, "비켜 줄 가수", () -> false)).isFalse();
        assertThat(digTrackIds(linked)).hasSize(1);
        verify(itunesClient, times(1)).lookupArtistTopTracks(List.of(seed), null);
        verify(similarSync, times(1)).syncArtist(eq(seedId), any());
    }

    @Test
    void 레이블을_읽지_않은_아티스트는_대표곡을_먼저_확인한_순으로_보충한다() {
        long newer = registered("나중에 모은 가수");
        long older = registered("먼저 모은 가수");
        long read = registered("레이블을 읽은 가수");
        collectedAt(newer, "2001-01-02");
        collectedAt(older, "2001-01-01");
        collectedAt(read, "2000-12-31");
        jdbc.update("UPDATE artists SET labels_checked_at = LOCALTIMESTAMP WHERE itunes_artist_id = ?", read);

        // 상한에 걸려도 먼저 모은 아티스트부터 고르므로 새로 들어온 아티스트에 계속 밀리지 않음
        assertThat(poolRepository.findArtistIdsWithoutLabels(1)).containsExactly(artistId(older));
        assertThat(poolRepository.findArtistIdsWithoutLabels(2)).containsExactly(artistId(older), artistId(newer));
    }

    @Test
    void iTunes_조회가_실패하면_등록한_시드는_남기고_부분_성공으로_기록한다() {
        User user = userRepository.save(new User("dig-fail-" + IDS.incrementAndGet(), "encoded"));
        long rated = newItunesArtistId();
        review(user, song(rated, "조회 실패 가수"), 10, LocalDateTime.now());
        when(itunesClient.lookupArtistTopTracks(anyList(), isNull())).thenThrow(new ResourceAccessException("down"));

        JobOutcome outcome = recorder.run(Job.DIG_POOL_SYNC, JobTrigger.SCHEDULE, null,
                runners.body(Job.DIG_POOL_SYNC));

        assertThat(outcome.status()).isEqualTo(JobRunStatus.PARTIAL);
        assertThat(outcome.summary()).contains("조회 실패로 남은 일은 다음 실행에");
        Artist artist = artistRepository.findByItunesArtistId(rated).orElseThrow();
        assertThat(artist.getDigStatus()).isEqualTo(ArtistImageStatus.PENDING);
    }

    @Test
    void 곡_리뷰를_저장하면_그_곡의_아티스트와_별점으로_즉시_수집을_요청한다() throws Exception {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        User author = userRepository.save(new User("dig-review-" + IDS.incrementAndGet(), "encoded"));

        mockMvc.perform(post("/api/reviews").header("Authorization", "Bearer " + jwtUtil.createJwtToken(author.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"itunesTrackId":%d,"rating":4.5,"comment":"좋음"}
                                """.formatted(IDS.incrementAndGet())))
                .andExpect(status().isCreated());

        verify(digOnDemand).requestForRating(eq(777L), eq("Test Artist"),
                argThat(rating -> rating.compareTo(new BigDecimal("4.5")) == 0));
    }

    @SuppressWarnings("unchecked")
    private List<Duration> intervalsGivenToItunes() {
        ArgumentCaptor<Supplier<Duration>> intervals = ArgumentCaptor.forClass(Supplier.class);
        verify(itunesCaller, atLeastOnce()).call(any(), intervals.capture());
        return intervals.getAllValues().stream().map(Supplier::get).toList();
    }

    @SuppressWarnings("unchecked")
    private Supplier<Duration> intervalGivenToSimilarSync(long seedItunesArtistId) {
        ArgumentCaptor<Supplier<Duration>> interval = ArgumentCaptor.forClass(Supplier.class);
        verify(similarSync).syncArtist(
                eq(artistRepository.findByItunesArtistId(seedItunesArtistId).orElseThrow().getId()),
                interval.capture());
        return interval.getValue();
    }

    private void collectedAt(long itunesArtistId, String date) {
        jdbc.update("UPDATE artists SET dig_status = 'FOUND', dig_checked_at = CAST(? AS DATE) WHERE itunes_artist_id = ?",
                date, itunesArtistId);
    }

    private Long artistId(long itunesArtistId) {
        return artistRepository.findByItunesArtistId(itunesArtistId).orElseThrow().getId();
    }

    private long registered(String name) {
        long itunesArtistId = newItunesArtistId();
        registrar.registerArtist(itunesArtistId, name);
        return itunesArtistId;
    }

    private long newItunesArtistId() {
        long id = IDS.incrementAndGet();
        itunesArtistIds.add(id);
        return id;
    }

    private void link(long seed, long similar, int position) {
        jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score, similar_artist_id)
                SELECT seed.id, ?, ?, '비슷한 가수', 50, linked.id
                FROM artists seed, artists linked
                WHERE seed.itunes_artist_id = ? AND linked.itunes_artist_id = ?
                """, position, "mbid-" + similar, seed, similar);
    }

    private List<Long> digTrackIds(long itunesArtistId) {
        return jdbc.queryForList("""
                SELECT song.itunes_track_id
                FROM artist_dig_tracks track
                JOIN artists artist ON artist.id = track.artist_id
                JOIN songs song ON song.id = track.song_id
                WHERE artist.itunes_artist_id = ?
                ORDER BY track.position
                """, Long.class, itunesArtistId);
    }

    private long song(long itunesArtistId, String artistName) {
        return jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count)
                VALUES (?, '평가한 곡', ?, ?, 2020, 0, 0, 0) RETURNING id
                """, Long.class, IDS.incrementAndGet(), artistName, itunesArtistId);
    }

    private long album(long itunesArtistId, String artistName) {
        return jdbc.queryForObject("""
                INSERT INTO albums (itunes_collection_id, title, artist, itunes_artist_id, created_at)
                VALUES (?, '담은 앨범', ?, ?, LOCALTIMESTAMP) RETURNING id
                """, Long.class, IDS.incrementAndGet(), artistName, itunesArtistId);
    }

    private void review(User user, long songId, int ratingHalf, LocalDateTime createdAt) {
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) VALUES (?, ?, ?, ?, 0)",
                user.getId(), songId, ratingHalf, Timestamp.valueOf(createdAt));
    }

    private void digFeedback(User user, long songId, String action) {
        jdbc.update("""
                INSERT INTO dig_feedback (user_id, song_id, action, created_at, updated_at)
                VALUES (?, ?, ?, LOCALTIMESTAMP, LOCALTIMESTAMP)
                """, user.getId(), songId, action);
    }

    private void listenLaterAlbum(User user, long albumId) {
        jdbc.update("INSERT INTO listen_later (user_id, album_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)",
                user.getId(), albumId);
    }

    private List<String> labels(long itunesArtistId) {
        return jdbc.queryForList("""
                SELECT label.kind || ':' || label.name
                FROM artist_labels label JOIN artists artist ON artist.id = label.artist_id
                WHERE artist.itunes_artist_id = ?
                ORDER BY label.id
                """, String.class, itunesArtistId);
    }

    private static ItunesResultDto collection(long itunesArtistId, String copyright) {
        ItunesResultDto album = new ItunesResultDto();
        album.setWrapperType("collection");
        album.setArtistId(itunesArtistId);
        album.setCollectionId(IDS.incrementAndGet());
        album.setCopyright(copyright);
        return album;
    }

    private static ItunesResultDto artistEntry(long itunesArtistId) {
        ItunesResultDto artist = new ItunesResultDto();
        artist.setWrapperType("artist");
        artist.setArtistId(itunesArtistId);
        artist.setArtistName("가수 " + itunesArtistId);
        return artist;
    }

    private static ItunesResultDto track(long itunesArtistId, long trackId, String title) {
        ItunesResultDto track = new ItunesResultDto();
        track.setWrapperType("track");
        track.setKind("song");
        track.setArtistId(itunesArtistId);
        track.setArtistName("가수 " + itunesArtistId);
        track.setCollectionArtistName("가수 " + itunesArtistId);
        track.setTrackId(trackId);
        track.setTrackName(title);
        track.setCollectionId(trackId * 10);
        track.setCollectionName("음반 " + trackId);
        track.setTrackViewUrl("https://music.apple.com/us/album/test/" + trackId * 10 + "?i=" + trackId);
        track.setPrimaryGenreName("Alternative");
        track.setReleaseDate("2019-03-01T08:00:00Z");
        track.setPreviewUrl("https://audio-ssl.itunes.apple.com/test/" + trackId + ".m4a");
        return track;
    }
}
