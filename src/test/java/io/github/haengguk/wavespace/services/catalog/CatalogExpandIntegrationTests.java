package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.config.WikimediaProperties;
import io.github.haengguk.wavespace.dto.ArtistSeed;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.models.MbidSource;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigPoolRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.AppleGenreFeedClient.FeedArtist;
import io.github.haengguk.wavespace.services.catalog.CatalogExpandService.ExpandResult;
import io.github.haengguk.wavespace.services.catalog.ListenBrainzClient.SimilarArtist;
import io.github.haengguk.wavespace.services.catalog.MissingArtistFinder.Remaining;
import io.github.haengguk.wavespace.services.catalog.PickedArtists.PickedArtist;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.AppleArtist;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.KoreanArtist;
import io.github.haengguk.wavespace.services.jobs.JobOutcome;
import io.github.haengguk.wavespace.services.jobs.JobOutcomes;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.ResourceAccessException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.AdditionalAnswers.delegatesTo;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 외부 API는 모두 가짜이고 호출마다 정한 시간만큼 시계를 움직여 시간 상한, 거르기, 이어가기를 확인
@PostgreSqlIntegrationTest
class CatalogExpandIntegrationTests {

    private static final LocalDateTime DAY = LocalDateTime.of(2026, 12, 17, 0, 0);
    private static final String KR = "KR";

    @MockitoBean
    private ItunesClient itunesClient;
    @MockitoBean
    private AppleGenreFeedClient feedClient;
    @MockitoBean
    private WikidataQueryClient wikidataClient;
    @MockitoBean
    private ListenBrainzClient listenBrainzClient;
    @MockitoBean
    private MusicBrainzClient musicBrainzClient;
    @MockitoBean
    private ArtistImageSyncService imageSync;
    @MockitoBean
    private ArtistImageOnDemandService imageOnDemand;

    @Autowired
    private ArtistCandidateRepository candidateRepository;
    @Autowired
    private ArtistCandidateWriter candidateWriter;
    @Autowired
    private CandidateScreening screening;
    @Autowired
    private ArtistTrackLookup trackLookup;
    @Autowired
    private ArtistDigTrackWriter trackWriter;
    @Autowired
    private ArtistLabelCollector labelCollector;
    @Autowired
    private ArtistSimilarSyncService similarSync;
    @Autowired
    private ArtistDigTrackSyncService digTrackSync;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ArtistRegistrar registrar;
    @Autowired
    private DigPoolRepository poolRepository;
    @Autowired
    private DigCandidateRepository digCandidateRepository;
    @Autowired
    private DigSessionProperties digProperties;
    @Autowired
    private WikimediaProperties wikimediaProperties;
    @Autowired
    @Qualifier(CatalogConfig.ITUNES_BATCH_CALLER)
    private ThrottledCaller itunesCaller;
    @Autowired
    @Qualifier(CatalogConfig.WIKIMEDIA_CALLER)
    private ThrottledCaller wikimediaCaller;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbc;

    private final MovingClock clock = new MovingClock();
    private final List<PickedArtist> picked = new ArrayList<>();
    private final Map<Long, List<ItunesResultDto>> defaultStore = new HashMap<>();
    private final Map<Long, List<ItunesResultDto>> krStore = new HashMap<>();
    // 응답에서 아티스트 항목까지 통째로 빠지는 ID
    private final Set<Long> absent = new HashSet<>();
    // 한국 스토어 응답에서만 빠지는 ID
    private final Set<Long> absentInKr = new HashSet<>();
    private Duration itunesTime = Duration.ZERO;
    private Duration similarTime = Duration.ZERO;

    @BeforeEach
    void setUp() {
        clean();
        reset(itunesClient, feedClient, wikidataClient, listenBrainzClient, musicBrainzClient, imageSync);
        when(listenBrainzClient.configured()).thenReturn(true);
        when(musicBrainzClient.configured()).thenReturn(true);
        when(itunesClient.lookupArtistTopTracks(anyList(), any())).thenAnswer(invocation -> {
            clock.advance(itunesTime);
            boolean kr = KR.equals(invocation.getArgument(1));
            Map<Long, List<ItunesResultDto>> store = kr ? krStore : defaultStore;
            List<ItunesResultDto> results = new ArrayList<>();
            for (Long id : invocation.<List<Long>>getArgument(0)) {
                if (!absent.contains(id) && !(kr && absentInKr.contains(id))) {
                    results.add(artistEntry(id));
                    results.addAll(store.getOrDefault(id, List.of()));
                }
            }
            return results;
        });
        when(itunesClient.lookupRecentAlbums(anyList(), any())).thenAnswer(invocation -> {
            clock.advance(itunesTime);
            List<ItunesResultDto> albums = new ArrayList<>();
            invocation.<List<Long>>getArgument(0).forEach(id -> albums.add(album(id)));
            return albums;
        });
        when(listenBrainzClient.findSimilarArtists(anyString())).thenAnswer(invocation -> {
            clock.advance(similarTime);
            return List.of(new SimilarArtist(UUID.randomUUID().toString(), "모르는 가수", 10));
        });
        clock.set(DAY.withHour(2));
    }

    @AfterEach
    void clean() {
        jdbc.update("DELETE FROM reviews");
        jdbc.update("DELETE FROM artist_candidates");
        jdbc.update("DELETE FROM artist_candidate_sources");
        jdbc.update("DELETE FROM artist_subgenres");
        jdbc.update("DELETE FROM artists");
        jdbc.update("DELETE FROM songs");
    }

    @Test
    void 두시_오십분이_되면_다음_조회를_시작하지_않고_받은_결과는_저장하며_성공으로_기록한다() {
        List<Long> ids = registeredWithSongs(1, 30);
        artist(901, UUID.randomUUID().toString(), "FOUND");
        clock.set(DAY.withHour(2).withMinute(45));
        itunesTime = Duration.ofMinutes(2);

        ExpandResult result = service("feeds-per-run=0").expand();

        // 대표곡 02:45, 레이블 02:47, 대표곡 02:49. 그 호출이 02:51에 끝나 레이블과 셋째 묶음은 시작하지 않음
        verify(itunesClient, times(2)).lookupArtistTopTracks(anyList(), isNull());
        verify(itunesClient, times(1)).lookupRecentAlbums(anyList(), any());
        assertThat(digStatuses(ids.subList(0, 20))).containsOnly("FOUND");
        assertThat(digStatuses(ids.subList(20, 30))).containsOnly("PENDING");
        assertThat(poolRepository.findArtistIdsWithoutLabels(100)).hasSize(10 + 1);
        assertThat(result.timeLimited()).isTrue();
        JobOutcome outcome = JobOutcomes.catalogExpand(result);
        assertThat(outcome.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(outcome.summary()).endsWith("시간 상한으로 다음 실행에 넘김(대표곡 10명, 유사 연결 1명)");

        // 다음 날은 남은 열 명부터
        reset(listenBrainzClient);
        clock.set(DAY.plusDays(1).withHour(2));
        itunesTime = Duration.ZERO;
        ExpandResult next = service("feeds-per-run=0").expand();
        verify(itunesClient).lookupArtistTopTracks(ids.subList(20, 30), null);
        assertThat(next.artistsChecked()).isEqualTo(10);
        assertThat(next.timeLimited()).isFalse();
    }

    @Test
    void 한국_스토어를_조회하기_전에_멈추면_그_아티스트는_곡이_없는_것으로_보지_않는다() {
        List<Long> ids = registeredWithSongs(1, 2);
        defaultStore.remove(ids.get(1));
        clock.set(DAY.withHour(2).withMinute(49));
        itunesTime = Duration.ofMinutes(1);

        ExpandResult result = service("feeds-per-run=0").expand();

        verify(itunesClient, never()).lookupArtistTopTracks(anyList(), eq(KR));
        assertThat(digStatuses(ids)).containsExactly("FOUND", "PENDING");
        assertThat(artistRepository.findByItunesArtistId(ids.get(1)).orElseThrow().getDigCheckedAt()).isNull();
        assertThat(result.artistsLeft()).isEqualTo(1);
    }

    @Test
    void 유사_연결_도중에_멈추면_남은_아티스트가_다음_실행의_앞_순서다() {
        List<String> mbids = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            mbids.add(UUID.randomUUID().toString());
            artist(i, mbids.get(i - 1), "FOUND");
        }
        clock.set(DAY.withHour(2).withMinute(49));
        similarTime = Duration.ofSeconds(30);

        ExpandResult result = service("feeds-per-run=0", "similar-per-run=4").expand();

        assertThat(result.similarChecked()).isEqualTo(2);
        assertThat(result.similarLeft()).isEqualTo(2);
        assertThat(result.timeLimited()).isTrue();
        assertThat(result.interrupted()).isFalse();
        verify(listenBrainzClient, times(2)).findSimilarArtists(anyString());

        clock.set(DAY.plusDays(1).withHour(2));
        assertThat(service("feeds-per-run=0", "similar-per-run=2").expand().similarChecked()).isEqualTo(2);
        for (String mbid : mbids.subList(0, 4)) {
            verify(listenBrainzClient, times(1)).findSimilarArtists(mbid);
        }
        verify(listenBrainzClient, never()).findSimilarArtists(mbids.get(4));
        verify(musicBrainzClient, never()).findAppleMusicArtistIds(anyString());
        verify(imageOnDemand, never()).requestLinked(any());
    }

    @Test
    void 낮에_실행하면_50분_상한만_걸리고_백업_시간에는_시작하지_않는다() {
        registeredWithSongs(1, 40);
        itunesTime = Duration.ofMinutes(26);

        for (LocalDateTime quiet : List.of(DAY.withHour(2).withMinute(50), DAY.withHour(3).withMinute(19))) {
            clock.set(quiet);
            ExpandResult skipped = service().expand();
            JobOutcome outcome = JobOutcomes.catalogExpand(skipped);
            assertThat(outcome.status()).isEqualTo(JobRunStatus.SKIPPED);
            assertThat(outcome.summary()).isEqualTo("02:50~03:20에는 DB 백업과 겹치지 않도록 시작하지 않음");
        }
        verify(itunesClient, never()).lookupArtistTopTracks(anyList(), any());
        verify(feedClient, never()).fetchTopArtists(anyString(), anyInt());

        clock.set(DAY.withHour(14));
        ExpandResult result = service("feeds-per-run=0").expand();
        // 14:00 대표곡, 14:26 레이블, 14:52에 멈춤
        assertThat(result.artistsFound()).isEqualTo(10);
        assertThat(result.artistsLeft()).isEqualTo(30);

        itunesTime = Duration.ZERO;
        clock.set(DAY.withHour(3).withMinute(20));
        assertThat(service("feeds-per-run=0").expand().artistsFound()).isEqualTo(30);
    }

    @Test
    void 대표곡_조회가_실패하면_부분_성공이고_유사_연결은_계속한다() {
        registeredWithSongs(1, 3);
        artist(901, UUID.randomUUID().toString(), "FOUND");
        when(itunesClient.lookupArtistTopTracks(anyList(), isNull())).thenThrow(new ResourceAccessException("down"));

        ExpandResult result = service("feeds-per-run=0").expand();

        JobOutcome outcome = JobOutcomes.catalogExpand(result);
        assertThat(outcome.status()).isEqualTo(JobRunStatus.PARTIAL);
        assertThat(outcome.summary()).endsWith("조회 실패로 남은 일은 다음 실행에").doesNotContain("시간 상한");
        assertThat(result.similarChecked()).isEqualTo(1);
    }

    @Test
    void 같은_묶음의_조회가_계속_실패해도_다음_실행은_그_뒤의_아티스트로_나아간다() {
        List<Long> ids = registeredWithSongs(1, 20);
        doThrow(new ResourceAccessException("down")).when(itunesClient)
                .lookupArtistTopTracks(argThat(batch -> batch != null && batch.contains(1L)), isNull());

        assertThat(service("feeds-per-run=0").expand().artistsFound()).isZero();
        assertThat(digStatuses(ids)).containsOnly("PENDING");

        ExpandResult next = service("feeds-per-run=0").expand();
        assertThat(next.artistsFound()).isEqualTo(10);
        assertThat(next.interrupted()).isTrue();
        assertThat(digStatuses(ids.subList(0, 10))).containsOnly("PENDING");
        assertThat(digStatuses(ids.subList(10, 20))).containsOnly("FOUND");
    }

    @Test
    void 조회가_실패한_후보는_맨_뒤로_미루되_빠진_횟수로_세지_않는다() {
        for (int id = 51; id <= 62; id++) {
            candidate(id, false, null);
            songs(id, 3);
        }
        doThrow(new ResourceAccessException("down")).when(itunesClient)
                .lookupArtistTopTracks(argThat(batch -> batch != null && batch.contains(51L)), isNull());

        service("feeds-per-run=0").expand();
        assertThat(jdbc.queryForObject("SELECT MAX(miss_count) FROM artist_candidates", Integer.class)).isZero();

        // 아직 보지 않은 두 명이 앞으로 옴. 실패하는 묶음이 다시 섞이지 않도록 두 명만 고름
        assertThat(service("feeds-per-run=0", "artists-per-run=2", "domestic-per-run=0").expand().artistsFound())
                .isEqualTo(2);
        assertThat(collected()).containsExactly(61L, 62L);
        assertThat(candidate(51)).isEqualTo("PENDING:-");
    }

    @Test
    void 피드가_실패해도_대표곡은_계속_모으고_부분_성공으로_기록한다() {
        List<Long> ids = registeredWithSongs(1, 3);
        when(feedClient.fetchTopArtists(anyString(), anyInt())).thenThrow(new ResourceAccessException("down"));

        ExpandResult result = service().expand();

        assertThat(digStatuses(ids)).containsOnly("FOUND");
        assertThat(JobOutcomes.catalogExpand(result).status()).isEqualTo(JobRunStatus.PARTIAL);
    }

    @Test
    void ListenBrainz가_한_명만_실패하면_이어_가고_세_번_연속_실패하면_멈춘다() {
        List<String> mbids = IntStream.rangeClosed(1, 6).mapToObj(i -> {
            String mbid = UUID.randomUUID().toString();
            artist(i, mbid, "FOUND");
            return mbid;
        }).toList();
        when(listenBrainzClient.findSimilarArtists(mbids.get(0))).thenThrow(new ResourceAccessException("down"));

        ExpandResult one = service("feeds-per-run=0").expand();
        assertThat(one.similarChecked()).isEqualTo(5);
        assertThat(one.interrupted()).isTrue();

        jdbc.update("UPDATE artists SET similar_status = 'PENDING'");
        reset(listenBrainzClient);
        when(listenBrainzClient.configured()).thenReturn(true);
        when(listenBrainzClient.findSimilarArtists(anyString())).thenThrow(new ResourceAccessException("down"));
        ExpandResult down = service("feeds-per-run=0").expand();
        assertThat(down.similarChecked()).isZero();
        verify(listenBrainzClient, times(3)).findSimilarArtists(anyString());
    }

    @Test
    void 유사_연결이_계속_실패하는_아티스트가_앞에_모여도_다음_실행은_그_뒤로_나아간다() {
        List<String> mbids = IntStream.rangeClosed(1, 5).mapToObj(i -> {
            String mbid = UUID.randomUUID().toString();
            artist(i, mbid, "FOUND");
            return mbid;
        }).toList();
        mbids.subList(0, 3).forEach(mbid -> doThrow(new ResourceAccessException("down")).when(listenBrainzClient)
                .findSimilarArtists(mbid));

        assertThat(service("feeds-per-run=0").expand().similarChecked()).isZero();
        assertThat(service("feeds-per-run=0").expand().similarChecked()).isEqualTo(2);

        assertThat(jdbc.queryForList("SELECT similar_status FROM artists ORDER BY itunes_artist_id", String.class))
                .containsExactly("PENDING", "PENDING", "PENDING", "FOUND", "FOUND");
    }

    @Test
    void 한_명의_유사_연결_저장이_실패해도_다음_아티스트로_이어_간다() {
        String broken = UUID.randomUUID().toString();
        artist(1, broken, "FOUND");
        artist(2, UUID.randomUUID().toString(), "FOUND");
        // 같은 MBID가 두 번 와 유니크 제약에 걸림
        String repeated = UUID.randomUUID().toString();
        when(listenBrainzClient.findSimilarArtists(broken)).thenReturn(List.of(
                new SimilarArtist(repeated, "가수", 10), new SimilarArtist(repeated, "가수", 9)));

        ExpandResult result = service("feeds-per-run=0").expand();

        assertThat(result.similarChecked()).isEqualTo(1);
        assertThat(result.interrupted()).isTrue();
        assertThat(jdbc.queryForList("SELECT similar_status FROM artists ORDER BY itunes_artist_id", String.class))
                .containsExactly("PENDING", "FOUND");
    }

    @Test
    void 빈_유사_연결을_채우다_실패해도_나머지_단계를_진행하고_부분_성공으로_기록한다() {
        List<Long> ids = registeredWithSongs(1, 3);
        artist(901, UUID.randomUUID().toString(), "FOUND");
        DigPoolRepository failing = mock(DigPoolRepository.class, delegatesTo(poolRepository));
        doThrow(new CannotAcquireLockException("deadlock")).when(failing).fillSimilarLinks();

        ExpandResult result = service(failing, "feeds-per-run=0").expand();

        assertThat(digStatuses(ids)).containsOnly("FOUND");
        assertThat(result.similarChecked()).isEqualTo(1);
        assertThat(JobOutcomes.catalogExpand(result).status()).isEqualTo(JobRunStatus.PARTIAL);
    }

    @Test
    void 통과한_후보는_iTunes_이름과_MBID로_등록하고_대표곡과_레이블_하위_장르를_남긴다() {
        String mbid = UUID.randomUUID().toString();
        when(feedClient.fetchTopArtists("us", 1231)).thenReturn(List.of(new FeedArtist(11, "lee heemoon"),
                new FeedArtist(12, "노래방 반주 팀"), new FeedArtist(13, "Rock-A-Bye Kids")));
        when(wikidataClient.findKoreanArtists()).thenReturn(List.of(new KoreanArtist(11, "이희문", mbid)));
        defaultStore.put(11L, List.of(track(11, "Mr. Brightside", "Korean Indie"), track(11, "둘째 곡", "Pop"),
                track(11, "둘째 곡 (Inst.)", "Pop"), track(11, "셋째 곡 (MR)", "Pop"), track(11, "셋째 곡", "펑크")));
        ItunesResultDto kids = track(13, "Twinkle", "Children's Music");
        defaultStore.put(13L, List.of(kids, track(13, "Star", "Children's Music"), track(13, "Sheep", "Pop")));

        ExpandResult result = service().expand();

        Artist artist = artistRepository.findByItunesArtistId(11L).orElseThrow();
        assertThat(artist.getName()).isEqualTo("가수 11");
        assertThat(artist.getMusicbrainzId()).isEqualTo(mbid);
        assertThat(artist.getMbidSource()).isEqualTo(MbidSource.WIKIDATA);
        assertThat(artist.getLabelsCheckedAt()).isNotNull();
        assertThat(digTitles(11)).containsExactly("Mr. Brightside", "둘째 곡", "셋째 곡");
        assertThat(subgenres(11)).containsExactly("1231:FEED");
        assertThat(candidate(11)).isEqualTo("ACCEPTED:-");
        assertThat(candidate(12)).isEqualTo("REJECTED:NAME");
        assertThat(candidate(13)).isEqualTo("REJECTED:GENRE");
        assertThat(artistRepository.findByItunesArtistId(13L)).isEmpty();
        verify(itunesClient, never()).lookupArtistTopTracks(List.of(12L), null);
        assertThat(result.domesticFound()).isEqualTo(1);
        assertThat(result.tracks()).isEqualTo(3);
        assertThat(result.rejected()).isEqualTo(1);
        // 유사 연결까지 같은 실행에서 받음
        assertThat(result.similarChecked()).isEqualTo(1);
    }

    @Test
    void 두_곡뿐인_후보는_제외되지만_사용자가_평가하면_등록되고_시드가_된다() {
        candidate(21, true, null);
        defaultStore.put(21L, List.of(track(21, "첫 곡", "Pop"), track(21, "둘째 곡", "Pop")));

        service("feeds-per-run=0").expand();

        assertThat(candidate(21)).isEqualTo("REJECTED:TOO_FEW_SONGS");
        assertThat(artistRepository.findByItunesArtistId(21L)).isEmpty();

        User user = userRepository.save(new User("expand-" + System.nanoTime(), "encoded"));
        Long song = jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count)
                VALUES (2100, '첫 곡', '신인', 21, 2026, 0, 0, 0) RETURNING id
                """, Long.class);
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) "
                + "VALUES (?, ?, 9, LOCALTIMESTAMP, 0)", user.getId(), song);
        digTrackSync.syncPool();

        assertThat(digStatuses(List.of(21L))).containsExactly("FOUND");
        assertThat(digTitles(21)).containsExactly("첫 곡", "둘째 곡");
        assertThat(poolRepository.findSeeds(LocalDateTime.now().minusDays(1), 8, 10))
                .extracting(ArtistSeed::itunesArtistId).containsExactly(21L);
    }

    @Test
    void 응답에서_빠진_아티스트는_대표곡을_지우지_않고_항목만_있고_곡이_없으면_NONE이다() {
        List<Long> ids = registeredWithSongs(1, 2);
        ids.forEach(id -> digTrackSync.collectForSeed(id, "가수"));
        assertThat(digStatuses(ids)).containsOnly("FOUND");
        jdbc.update("UPDATE artists SET dig_checked_at = LOCALTIMESTAMP - INTERVAL '40 days'");
        absent.add(1L);
        defaultStore.remove(2L);

        ids.forEach(id -> digTrackSync.collectForSeed(id, "가수"));

        assertThat(digStatuses(ids)).containsExactly("FOUND", "NONE");
        assertThat(digTitles(1)).hasSize(3);
        assertThat(digTitles(2)).isEmpty();
        assertThat(artistRepository.findByItunesArtistId(1L).orElseThrow().getDigCheckedAt())
                .isAfter(LocalDateTime.now().minusDays(1));
    }

    @Test
    void 기본_스토어에_항목만_있고_한국_스토어_응답에서_빠지면_곡이_없다고_보지_않는다() {
        registrar.registerArtist(1L, "국내 가수");
        krStore.put(1L, List.of(track(1, "국내 곡", "K-Pop")));
        digTrackSync.collectForSeed(1L, "국내 가수");
        assertThat(digTitles(1)).containsExactly("국내 곡");
        jdbc.update("UPDATE artists SET dig_checked_at = LOCALTIMESTAMP - INTERVAL '40 days'");
        candidate(71, true, null);
        krStore.put(71L, List.of(track(71, "첫 곡", "K-Pop"), track(71, "둘째 곡", "K-Pop"),
                track(71, "셋째 곡", "K-Pop")));
        absentInKr.addAll(List.of(1L, 71L));

        digTrackSync.collectForSeed(1L, "국내 가수");
        service("feeds-per-run=0").expand();

        assertThat(digStatuses(List.of(1L))).containsExactly("FOUND");
        assertThat(digTitles(1)).containsExactly("국내 곡");
        assertThat(candidate(71)).isEqualTo("PENDING:-");

        absentInKr.clear();
        service("feeds-per-run=0").expand();
        assertThat(digTitles(71)).containsExactly("첫 곡", "둘째 곡", "셋째 곡");
    }

    @Test
    void 함께_조회한_다른_아티스트의_협업곡만_온_아티스트는_응답에서_빠진_것으로_본다() {
        List<Long> ids = registeredWithSongs(1, 2);
        ids.forEach(id -> digTrackSync.collectForSeed(id, "가수"));
        jdbc.update("UPDATE artists SET dig_status = 'PENDING' WHERE itunes_artist_id = 1");
        absent.add(2L);
        // 1번의 응답에 2번 이름으로 낸 협업곡 하나가 섞여 옴
        defaultStore.put(1L, List.of(track(1, "곡 1", "Pop"), track(2, "협업곡", "Pop")));
        jdbc.update("UPDATE artists SET dig_status = 'PENDING'");

        service("feeds-per-run=0").expand();

        assertThat(digTitles(1)).containsExactly("곡 1");
        assertThat(digTitles(2)).hasSize(3).doesNotContain("협업곡");
    }

    @Test
    void 등록된_아티스트는_두_번_후보는_세_번_연속_빠지면_더_찾지_않는다() {
        registeredWithSongs(1, 1);
        candidate(31, false, null);
        absent.addAll(List.of(1L, 31L));

        service("feeds-per-run=0").expand();
        assertThat(digStatuses(List.of(1L))).containsExactly("PENDING");
        service("feeds-per-run=0").expand();
        assertThat(digStatuses(List.of(1L))).containsExactly("NONE");
        assertThat(candidate(31)).isEqualTo("PENDING:-");
        service("feeds-per-run=0").expand();
        assertThat(candidate(31)).isEqualTo("REJECTED:NOT_FOUND");
        assertThat(service("feeds-per-run=0").expand().artistsChecked()).isZero();
    }

    @Test
    void 새_아티스트의_MBID로_예전_목록의_빈_연결을_채우고_자기_자신과는_잇지_않는다() {
        String mbid = UUID.randomUUID().toString();
        String ownMbid = UUID.randomUUID().toString();
        long old = artist(1, ownMbid, "FOUND");
        jdbc.update("UPDATE artists SET similar_status = 'FOUND', similar_checked_at = LOCALTIMESTAMP");
        similar(old, 1, ownMbid);
        similar(old, 2, mbid);
        similar(old, 3, UUID.randomUUID().toString());
        candidate(41, true, mbid);
        songs(41, 3);

        assertThat(service("feeds-per-run=0").expand().linksFilled()).isZero();
        assertThat(service("feeds-per-run=0").expand().linksFilled()).isEqualTo(1);

        Long added = artistRepository.findByItunesArtistId(41L).orElseThrow().getId();
        assertThat(jdbc.queryForList("SELECT similar_artist_id FROM artist_similars WHERE artist_id = ? "
                + "ORDER BY position", Long.class, old)).containsExactly(null, added, null);
    }

    @Test
    void 같은_MBID를_쓰는_아티스트가_있으면_MBID_없이_등록한다() {
        String mbid = UUID.randomUUID().toString();
        artist(1, mbid, "FOUND");
        candidate(42, true, mbid);
        songs(42, 3);

        service("feeds-per-run=0").expand();

        assertThat(artistRepository.findByItunesArtistId(42L).orElseThrow().getMusicbrainzId()).isNull();
    }

    @Test
    void 아는_MBID로만_이은_아티스트가_시드가_되면_MusicBrainz까지_써서_한_번_더_잇는다() {
        String mbid = UUID.randomUUID().toString();
        artist(1, mbid, "FOUND");
        service("feeds-per-run=0").expand();
        Artist linked = artistRepository.findByItunesArtistId(1L).orElseThrow();
        assertThat(linked.getSimilarCheckedAt()).isNotNull();
        assertThat(linked.getSimilarLinkedAt()).isNull();
        assertThat(similarSync.isUnfinished(linked)).isTrue();
        verify(musicBrainzClient, never()).findAppleMusicArtistIds(anyString());

        digTrackSync.collectInBackground(1L, "가수", () -> false);

        verify(musicBrainzClient).findAppleMusicArtistIds(anyString());
        Artist relinked = artistRepository.findByItunesArtistId(1L).orElseThrow();
        assertThat(relinked.getSimilarLinkedAt()).isNotNull();
        assertThat(similarSync.needsCollection(relinked, LocalDateTime.now())).isFalse();
        assertThat(similarSync.isUnfinished(relinked)).isFalse();
        verify(listenBrainzClient, times(2)).findSimilarArtists(mbid);
    }

    @Test
    void 국내와_해외의_몫을_나눠_고르고_한쪽이_모자라면_다른_쪽이_채우며_등록된_아티스트가_먼저다() {
        for (int id = 101; id <= 120; id++) {
            candidate(id, true, null);
            songs(id, 3);
        }
        for (int id = 201; id <= 203; id++) {
            candidate(id, false, null);
            songs(id, 3);
        }
        registeredWithSongs(1, 1);

        ExpandResult first = service("feeds-per-run=0", "artists-per-run=10", "domestic-per-run=3").expand();

        // 해외는 등록된 한 명과 후보 세 명뿐이라 남는 세 자리를 국내가 채움
        assertThat(first.artistsFound()).isEqualTo(10);
        assertThat(first.domesticFound()).isEqualTo(6);
        assertThat(digStatuses(List.of(1L))).containsExactly("FOUND");
        assertThat(collected()).containsExactly(1L, 101L, 102L, 103L, 104L, 105L, 106L, 201L, 202L, 203L);

        // 여러 번 이어서 실행해도 매번 새 후보로 나아감
        ExpandResult second = service("feeds-per-run=0", "artists-per-run=10", "domestic-per-run=3").expand();
        ExpandResult third = service("feeds-per-run=0", "artists-per-run=10", "domestic-per-run=3").expand();
        assertThat(second.domesticFound()).isEqualTo(10);
        assertThat(third.domesticFound()).isEqualTo(4);
        assertThat(collected()).hasSize(24);
    }

    @Test
    void J_Pop_후보는_늦게_찾았어도_먼저_모으고_남은_자리만_국내와_해외가_나눈다() {
        for (int id = 101; id <= 110; id++) {
            candidate(id, true, null);
            candidate(id + 100, false, null);
            songs(id, 3);
            songs(id + 100, 3);
        }
        registeredWithSongs(1, 2);
        jpop(301, 302, 303);

        ExpandResult result = service("feeds-per-run=0", "artists-per-run=10", "domestic-per-run=3").expand();

        // J-Pop 셋을 뺀 일곱 자리에서 국내 몫은 둘(7 × 3/10)
        assertThat(result.artistsFound()).isEqualTo(10);
        assertThat(collected()).containsExactly(1L, 2L, 101L, 102L, 201L, 202L, 203L, 301L, 302L, 303L);
    }

    @Test
    void J_Pop_다음에는_늘릴_장르에서_한_명씩_번갈아_고르고_등록된_아티스트와_국내_후보는_그_뒤다() {
        registeredWithSongs(1, 2);
        candidate(101, true, null);
        songs(101, 3);
        feed(AppleSubgenre.HOUSE, 401, 402, 403, 404, 405);
        feed(AppleSubgenre.BOP, 501, 502, 503, 504, 505);
        feed(AppleSubgenre.GLAM_ROCK, 601);
        jpop(301);

        service("feeds-per-run=0", "artists-per-run=8", "domestic-per-run=3").expand();

        // 록이 먼저 떨어진 뒤의 자리는 재즈와 일렉트로닉이 나눠 채움
        assertThat(collected()).containsExactly(301L, 401L, 402L, 403L, 501L, 502L, 503L, 601L);

        service("feeds-per-run=0", "artists-per-run=8", "domestic-per-run=3").expand();

        assertThat(collected()).contains(404L, 405L, 504L, 505L, 1L, 2L, 101L);
    }

    @Test
    void 늘릴_장르_안에서는_하위_장르마다_앞_순위부터_고르고_두_장르에_나온_아티스트는_한_번만_고른다() {
        feed(AppleSubgenre.BOP, 501, 502, 503);
        feed(AppleSubgenre.COOL_JAZZ, 511, 512, 513);
        feed(AppleSubgenre.HOUSE, 501, 401);

        service("feeds-per-run=0", "artists-per-run=4", "domestic-per-run=0").expand();

        // 재즈 501, 일렉트로닉은 이미 고른 501을 건너뛴 401, 재즈 511, 일렉트로닉이 떨어져 재즈 502
        assertThat(collected()).containsExactly(401L, 501L, 502L, 511L);
    }

    @Test
    void 늘릴_장르를_비우면_예전처럼_등록된_아티스트와_국내_해외_몫으로_고른다() {
        registeredWithSongs(1, 1);
        candidate(201, false, null);
        songs(201, 3);
        feed(AppleSubgenre.BOP, 501);

        service("feeds-per-run=0", "artists-per-run=2", "domestic-per-run=0", "boosted-genres=").expand();

        assertThat(collected()).containsExactly(1L, 201L);
    }

    @Test
    void 상한까지_남은_자리가_적으면_J_Pop_후보가_그_자리를_채운다() {
        artist(901, UUID.randomUUID().toString(), "FOUND");
        candidate(201, false, null);
        songs(201, 3);
        jpop(301, 302);

        service("feeds-per-run=0", "max-artists=3").expand();

        assertThat(collected()).contains(301L, 302L).doesNotContain(201L);
    }

    @Test
    void J_Pop_후보의_조회가_계속_실패해도_다음_실행은_다른_후보로_나아간다() {
        candidate(201, false, null);
        songs(201, 3);
        jpop(301, 302);
        when(itunesClient.lookupArtistTopTracks(List.of(301L, 302L), null))
                .thenThrow(new ResourceAccessException("down"));

        ExpandResult failed = service("feeds-per-run=0", "artists-per-run=2", "domestic-per-run=0").expand();
        assertThat(failed.interrupted()).isTrue();
        assertThat(collected()).isEmpty();

        service("feeds-per-run=0", "artists-per-run=1", "domestic-per-run=0").expand();
        assertThat(collected()).containsExactly(201L);
    }

    @Test
    void 이미_등록된_J_Pop_아티스트도_조회한_적_없는_아티스트_중_먼저_모은다() {
        registeredWithSongs(1, 3);
        jdbc.update("INSERT INTO artist_subgenres (itunes_artist_id, subgenre_id, origin) VALUES (3, 27, 'FEED')");

        service("feeds-per-run=0", "artists-per-run=1", "domestic-per-run=0").expand();

        assertThat(collected()).containsExactly(3L);
    }

    @Test
    void 모은_아티스트가_상한에_이르면_후보와_대표곡은_건너뛰고_유사_연결만_계속한다() {
        registeredWithSongs(1, 5);
        artist(901, UUID.randomUUID().toString(), "FOUND");

        ExpandResult limited = service("max-artists=4", "feeds-per-run=0").expand();
        assertThat(limited.artistsFound()).isEqualTo(3);
        assertThat(limited.full()).isFalse();

        artist(902, UUID.randomUUID().toString(), "FOUND");
        ExpandResult full = service("max-artists=4").expand();
        assertThat(full.full()).isTrue();
        assertThat(full.artistsChecked()).isZero();
        assertThat(full.similarChecked()).isEqualTo(1);
        verify(feedClient, never()).fetchTopArtists(anyString(), anyInt());
        assertThat(JobOutcomes.catalogExpand(full).summary()).contains("상한에 이르러 후보와 대표곡은 건너뜀");
    }

    @Test
    void 명단은_적힌_순서로_맨_앞이고_이름만_있던_팀_J_Pop_나머지_차례로_고른다() {
        pick(12, 11);
        unlinked(21, owners(901, 3, "Rock"));
        jpop(301);
        candidate(201, false, null);
        songs(201, 3);

        service("feeds-per-run=0").expand();

        verify(itunesClient).lookupArtistTopTracks(List.of(12L, 11L, 21L, 301L, 201L), null);
        assertThat(collected()).contains(11L, 12L, 21L, 201L, 301L);
    }

    @Test
    void 이름만_있던_팀은_장르마다_번갈아_많이_나온_순으로_고르고_컨트리는_기타_K_Pop은_맨_뒤다() {
        List<Long> rock = owners(901, 4, "Rock");
        unlinked(22, rock.subList(0, 3));
        unlinked(23, rock.subList(0, 3));
        unlinked(21, rock);
        unlinked(31, owners(911, 3, "컨트리"));
        unlinked(41, owners(921, 3, "K-Pop"));
        unlinked(51, owners(931, 3, "Singer/Songwriter"));
        // 두 곳에만 나온 이름은 다른 후보와 같은 차례
        unlinked(61, rock.subList(0, 2));

        service("feeds-per-run=0").expand();

        // 줄은 록, 포크, 기타 순서
        verify(itunesClient).lookupArtistTopTracks(List.of(21L, 51L, 31L, 22L, 23L, 41L, 61L), null);
    }

    @Test
    void 기준을_0으로_두면_이름만_있던_팀을_앞에_두지_않는다() {
        unlinked(21, owners(901, 3, "Rock"));
        jpop(301);

        service("feeds-per-run=0", "similar-min-mentions=0").expand();

        verify(itunesClient).lookupArtistTopTracks(List.of(301L, 21L), null);
    }

    @Test
    void 이미_등록됐지만_대표곡이_없는_명단_팀도_먼저_한_번만_고른다() {
        registeredWithSongs(1, 3);
        pick(3);

        service("feeds-per-run=0").expand();

        verify(itunesClient).lookupArtistTopTracks(List.of(3L, 1L, 2L), null);
        assertThat(collected()).containsExactly(1L, 2L, 3L);
    }

    @Test
    void 명단_팀의_조회가_실패하면_다음_실행은_그_뒤의_팀으로_나아간다() {
        registeredWithSongs(1, 2);
        pick(11, 1);
        when(itunesClient.lookupArtistTopTracks(List.of(11L, 1L), null))
                .thenThrow(new ResourceAccessException("down"));

        assertThat(service("feeds-per-run=0", "artists-per-run=2", "domestic-per-run=0").expand().interrupted())
                .isTrue();
        assertThat(collected()).isEmpty();

        service("feeds-per-run=0", "artists-per-run=1", "domestic-per-run=0").expand();
        assertThat(collected()).containsExactly(2L);
    }

    @Test
    void 명단에_오르기_전에_장르로_거른_후보도_다시_열어_먼저_모은다() {
        candidate(11, false, null);
        candidate(12, false, null);
        jdbc.update("UPDATE artist_candidates SET status = 'REJECTED', checked_at = LOCALTIMESTAMP, "
                + "reject_reason = CASE itunes_artist_id WHEN 11 THEN 'GENRE' ELSE 'TOO_FEW_SONGS' END");
        pick(11, 12);

        service("feeds-per-run=0").expand();

        verify(itunesClient).lookupArtistTopTracks(List.of(11L), null);
        assertThat(candidate(11)).isEqualTo("ACCEPTED:-");
        assertThat(candidate(12)).isEqualTo("REJECTED:TOO_FEW_SONGS");
    }

    @Test
    void 상한에_이르면_명단도_후보로_넣거나_모으지_않는다() {
        artist(901, UUID.randomUUID().toString(), "FOUND");
        pick(11);

        ExpandResult result = service("max-artists=1").expand();

        assertThat(result.full()).isTrue();
        assertThat(collected()).containsExactly(901L);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM artist_candidates", Long.class)).isZero();
    }

    @Test
    void 먼저_채울_아티스트는_명단과_이름만_있던_팀을_겹치지_않게_세고_모으면_줄어든다() {
        List<Long> rock = owners(901, 3, "Rock");
        unlinked(21, rock);
        unlinked(22, rock);
        unlinked(41, owners(921, 3, "K-Pop"));
        pick(21, 11);
        candidate(11, true, null);

        assertThat(finder().remaining()).isEqualTo(new Remaining(2, 1));

        service("feeds-per-run=0", "artists-per-run=2", "domestic-per-run=0").expand();

        assertThat(finder().remaining()).isEqualTo(new Remaining(0, 1));
    }

    @Test
    void 상한에_이르러도_이름만_있던_등록된_아티스트를_찾아_같은_실행에서_연결을_잇는다() {
        String mbid = UUID.randomUUID().toString();
        List<Long> owners = new ArrayList<>();
        for (int i = 1; i <= 3; i++) {
            owners.add(artist(i, UUID.randomUUID().toString(), "FOUND"));
            similar(owners.get(i - 1), 1, mbid);
        }
        registrar.registerArtist(4L, "비슷한 가수");
        when(wikidataClient.findAppleArtists(any())).thenReturn(Map.of(mbid, new AppleArtist(4, false)));

        // 유사 목록을 새로 받으면 이은 연결까지 바뀌므로 끔
        ExpandResult result = service("max-artists=3", "similar-per-run=0").expand();

        assertThat(result.full()).isTrue();
        assertThat(result.linksFilled()).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM artist_similars link JOIN artists artist "
                + "ON artist.id = link.similar_artist_id WHERE artist.itunes_artist_id = 4", Long.class)).isEqualTo(3);
    }

    @Test
    void 예전에_모은_대표곡에서도_장르_이름이_하나로_정해지는_하위_장르를_채운다() {
        defaultStore.put(1L, List.of(track(1, "인디", "한국 인디"), track(1, "펑크", "펑크"), track(1, "OST", "Soundtrack"),
                track(1, "록", "Korean Rock")));
        registrar.registerArtist(1L, "가수");
        digTrackSync.collectForSeed(1L, "가수");
        assertThat(subgenres(1)).containsExactly("1231:SONG", "1249:SONG");
        jdbc.update("DELETE FROM artist_subgenres");

        service("feeds-per-run=0").expand();

        assertThat(subgenres(1)).containsExactly("1231:SONG", "1249:SONG");
    }

    private CatalogExpandService service(String... overrides) {
        return service(poolRepository, overrides);
    }

    private CatalogExpandService service(DigPoolRepository pool, String... overrides) {
        Map<String, String> values = new HashMap<>();
        Arrays.stream(overrides).map(override -> override.split("=", 2))
                .forEach(pair -> values.put("app.catalog.expand." + pair[0], pair[1]));
        CatalogExpandProperties properties = new Binder(new MapConfigurationPropertySource(values))
                .bindOrCreate("app.catalog.expand", CatalogExpandProperties.class);
        PickedArtists pickedArtists = new PickedArtists(picked);
        SimilarNameResolver nameResolver = new SimilarNameResolver(wikidataClient, candidateRepository,
                candidateWriter, wikimediaCaller, wikimediaProperties, properties, clock);
        ArtistCandidateCollector collector = new ArtistCandidateCollector(feedClient, wikidataClient,
                pickedArtists, candidateRepository, candidateWriter, itunesCaller, wikimediaCaller,
                wikimediaProperties, properties, clock);
        return new CatalogExpandService(nameResolver, collector,
                new MissingArtistFinder(pickedArtists, candidateRepository, pool, properties), candidateRepository,
                candidateWriter, screening, trackLookup, trackWriter, labelCollector, similarSync, artistRepository,
                pool, digCandidateRepository, digProperties, properties, clock);
    }

    private MissingArtistFinder finder() {
        return new MissingArtistFinder(new PickedArtists(picked), candidateRepository, poolRepository,
                new Binder(new MapConfigurationPropertySource(Map.of()))
                        .bindOrCreate("app.catalog.expand", CatalogExpandProperties.class));
    }

    // 직접 고른 명단에 적힌 순서대로 추가
    private void pick(long... itunesArtistIds) {
        for (long id : itunesArtistIds) {
            picked.add(new PickedArtist(id, "고른 가수 " + id, false));
            songs(id, 3);
        }
    }

    // 한 장르의 대표곡을 가진 아티스트. 비슷한 아티스트 목록의 주인
    private List<Long> owners(long firstItunesArtistId, int count, String genre) {
        List<Long> ids = new ArrayList<>();
        for (long id = firstItunesArtistId; id < firstItunesArtistId + count; id++) {
            registrar.registerArtist(id, "목록 주인 " + id);
            Long artistId = artistRepository.findByItunesArtistId(id).orElseThrow().getId();
            trackWriter.replace(artistId, List.of(track(id, "Song", genre).toSong()), DAY);
            ids.add(artistId);
        }
        return ids;
    }

    // 이 아티스트들의 비슷한 아티스트 목록에 이름만 있고, 다른 출처에서 후보로 먼저 찾은 팀
    private void unlinked(long itunesArtistId, List<Long> owners) {
        String mbid = UUID.randomUUID().toString();
        candidate(itunesArtistId, false, mbid);
        songs(itunesArtistId, 3);
        owners.forEach(owner -> similar(owner, 1 + jdbc.queryForObject(
                "SELECT COUNT(*) FROM artist_similars WHERE artist_id = ?", Integer.class, owner), mbid));
    }

    // 1~count번 아티스트를 대표곡 없이 등록하고 스토어에는 세 곡씩 둠
    private List<Long> registeredWithSongs(int from, int to) {
        List<Long> ids = new ArrayList<>();
        for (long id = from; id <= to; id++) {
            registrar.registerArtist(id, "Singer " + id);
            songs(id, 3);
            ids.add(id);
        }
        return ids;
    }

    private long artist(long itunesArtistId, String mbid, String digStatus) {
        return jdbc.queryForObject("""
                INSERT INTO artists (itunes_artist_id, name, musicbrainz_id, mbid_source, mbid_checked_at, dig_status,
                                     dig_checked_at)
                VALUES (?, '가수', ?, 'WIKIDATA', LOCALTIMESTAMP, ?, LOCALTIMESTAMP) RETURNING id
                """, Long.class, itunesArtistId, mbid, digStatus);
    }

    private void candidate(long itunesArtistId, boolean domestic, String mbid) {
        jdbc.update("""
                INSERT INTO artist_candidates (itunes_artist_id, name, origin, domestic, musicbrainz_id, found_at)
                VALUES (?, '후보', 'WIKIDATA', ?, ?, TIMESTAMP '2026-12-01 00:00:00')
                """, itunesArtistId, domestic, mbid);
    }

    private void jpop(long... itunesArtistIds) {
        feed(AppleSubgenre.J_POP, itunesArtistIds);
    }

    // 다른 후보보다 늦게 하위 장르 피드에서 순위대로 찾은 후보
    private void feed(AppleSubgenre subgenre, long... itunesArtistIds) {
        for (long id : itunesArtistIds) {
            jdbc.update("""
                    INSERT INTO artist_candidates (itunes_artist_id, name, origin, domestic, found_at)
                    VALUES (?, '후보', 'GENRE_FEED', FALSE, TIMESTAMP '2026-12-10 00:00:00')
                    ON CONFLICT (itunes_artist_id) DO NOTHING
                    """, id);
            jdbc.update("INSERT INTO artist_subgenres (itunes_artist_id, subgenre_id, origin) VALUES (?, ?, 'FEED')",
                    id, subgenre.getId());
            songs(id, 3);
        }
    }

    private String candidate(long itunesArtistId) {
        return jdbc.queryForObject("SELECT status || ':' || COALESCE(reject_reason, '-') FROM artist_candidates "
                + "WHERE itunes_artist_id = ?", String.class, itunesArtistId);
    }

    private void similar(long artistId, int position, String mbid) {
        jdbc.update("INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score) "
                + "VALUES (?, ?, ?, '비슷한 가수', 10)", artistId, position, mbid);
    }

    private void songs(long itunesArtistId, int count) {
        defaultStore.put(itunesArtistId, IntStream.rangeClosed(1, count)
                .mapToObj(i -> track(itunesArtistId, "Song " + i, "Pop")).toList());
    }

    private List<String> digStatuses(List<Long> itunesArtistIds) {
        return itunesArtistIds.stream()
                .map(id -> artistRepository.findByItunesArtistId(id).orElseThrow().getDigStatus().name())
                .toList();
    }

    private List<Long> collected() {
        return jdbc.queryForList("SELECT itunes_artist_id FROM artists WHERE dig_status = 'FOUND' "
                + "ORDER BY itunes_artist_id", Long.class);
    }

    private List<String> digTitles(long itunesArtistId) {
        return jdbc.queryForList("""
                SELECT song.title FROM artist_dig_tracks track
                JOIN artists artist ON artist.id = track.artist_id JOIN songs song ON song.id = track.song_id
                WHERE artist.itunes_artist_id = ? ORDER BY track.position
                """, String.class, itunesArtistId);
    }

    private List<String> subgenres(long itunesArtistId) {
        return jdbc.queryForList("SELECT subgenre_id || ':' || origin FROM artist_subgenres "
                + "WHERE itunes_artist_id = ? ORDER BY subgenre_id", String.class, itunesArtistId);
    }

    private static ItunesResultDto artistEntry(long itunesArtistId) {
        ItunesResultDto artist = new ItunesResultDto();
        artist.setWrapperType("artist");
        artist.setArtistId(itunesArtistId);
        artist.setArtistName("가수 " + itunesArtistId);
        artist.setPrimaryGenreName("Pop");
        return artist;
    }

    private static ItunesResultDto album(long itunesArtistId) {
        ItunesResultDto album = new ItunesResultDto();
        album.setWrapperType("collection");
        album.setArtistId(itunesArtistId);
        album.setCopyright("℗ 2024 Small Label");
        return album;
    }

    private static ItunesResultDto track(long itunesArtistId, String title, String genre) {
        long trackId = itunesArtistId * 100_000 + Math.floorMod(title.hashCode(), 100_000);
        ItunesResultDto track = new ItunesResultDto();
        track.setWrapperType("track");
        track.setKind("song");
        track.setArtistId(itunesArtistId);
        track.setArtistName("Singer " + itunesArtistId);
        track.setTrackId(trackId);
        track.setTrackName(title);
        track.setCollectionId(trackId);
        track.setCollectionName("Album");
        track.setPrimaryGenreName(genre);
        track.setReleaseDate("2024-03-01T08:00:00Z");
        track.setPreviewUrl("https://audio-ssl.itunes.apple.com/test/" + trackId + ".m4a");
        return track;
    }

    private static final class MovingClock extends Clock {

        private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
        private Instant now = Instant.EPOCH;

        void set(LocalDateTime time) {
            now = time.atZone(SEOUL).toInstant();
        }

        void advance(Duration duration) {
            now = now.plus(duration);
        }

        @Override
        public ZoneId getZone() {
            return SEOUL;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
