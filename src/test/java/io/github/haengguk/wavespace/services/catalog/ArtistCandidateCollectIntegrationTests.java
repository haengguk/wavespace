package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.CandidateRejectReason;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository.DueCandidate;
import io.github.haengguk.wavespace.repositories.ArtistCandidateRepository.UnlinkedName;
import io.github.haengguk.wavespace.services.catalog.AppleGenreFeedClient.FeedArtist;
import io.github.haengguk.wavespace.services.catalog.ArtistCandidateCollector.Result;
import io.github.haengguk.wavespace.services.catalog.ArtistCandidateWriter.SimilarNamesSaved;
import io.github.haengguk.wavespace.services.catalog.PickedArtists.PickedArtist;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.AppleArtist;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.KoreanArtist;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.ResourceAccessException;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 피드와 위키데이터는 가짜로 두고 후보·하위 장르 저장과 여러 번 이어서 읽는 순서를 확인
@PostgreSqlIntegrationTest
class ArtistCandidateCollectIntegrationTests {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 17, 2, 0);
    private static final String MBID = "0120a497-1779-4a8b-9a05-f08f88ecf3a7";
    private static final int KOREAN_INDIE = 1231;
    private static final int K_POP = 51;

    @MockitoBean
    private AppleGenreFeedClient feedClient;
    @MockitoBean
    private WikidataQueryClient wikidataClient;
    // 저장소의 실제 명단이 후보에 섞이지 않게 비워 둠
    @MockitoBean
    private PickedArtists pickedArtists;
    @MockitoBean
    private Clock clock;

    @Autowired
    private ArtistCandidateCollector collector;
    @Autowired
    private SimilarNameResolver nameResolver;
    @Autowired
    private ArtistCandidateWriter writer;
    @Autowired
    private ArtistCandidateRepository repository;
    @Autowired
    private ArtistRegistrar registrar;
    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void setUp() {
        reset(feedClient, wikidataClient, pickedArtists);
        clean();
        at(NOW);
    }

    @AfterEach
    void clean() {
        jdbc.update("DELETE FROM artist_similars");
        jdbc.update("DELETE FROM artist_candidates");
        jdbc.update("DELETE FROM artist_candidate_sources");
        jdbc.update("DELETE FROM artist_subgenres WHERE itunes_artist_id BETWEEN 963000 AND 963999");
        jdbc.update("DELETE FROM artists WHERE itunes_artist_id BETWEEN 963000 AND 963999");
    }

    @Test
    void 피드의_아티스트는_후보와_하위_장르로_저장하고_등록된_아티스트는_하위_장르만_남긴다() {
        registrar.registerArtist(963001L, "이미 있는 가수");
        when(feedClient.fetchTopArtists("us", KOREAN_INDIE)).thenReturn(List.of(new FeedArtist(963001, "이미 있는 가수"),
                new FeedArtist(963002, "혁오"), new FeedArtist(963003, "금영노래방")));
        when(feedClient.fetchTopArtists("us", 1132)).thenReturn(List.of(new FeedArtist(963004, "Blur")));

        collectAllFeeds();

        assertThat(jdbc.queryForList("""
                SELECT itunes_artist_id || ':' || origin || ':' || domestic || ':' || status || ':'
                       || COALESCE(reject_reason, '-')
                FROM artist_candidates ORDER BY itunes_artist_id
                """, String.class)).containsExactly("963002:GENRE_FEED:true:PENDING:-",
                "963003:GENRE_FEED:true:REJECTED:NAME", "963004:GENRE_FEED:false:PENDING:-");
        assertThat(jdbc.queryForList("""
                SELECT itunes_artist_id || ':' || subgenre_id || ':' || origin FROM artist_subgenres
                WHERE itunes_artist_id BETWEEN 963000 AND 963999 ORDER BY itunes_artist_id
                """, String.class)).containsExactly("963001:1231:FEED", "963002:1231:FEED", "963003:1231:FEED",
                "963004:1132:FEED");
    }

    @Test
    void 여러_번_실행하면_읽지_않은_피드로_이어_가고_일본_스토어는_한국_장르와_J_Pop만_읽는다() {
        Set<String> requested = new HashSet<>();
        List<String> order = new ArrayList<>();
        when(feedClient.fetchTopArtists(anyString(), anyInt())).thenAnswer(invocation -> {
            String feed = invocation.getArgument(0) + ":" + invocation.getArgument(1);
            order.add(feed);
            requested.add(feed);
            return List.of();
        });

        int runs = 0;
        while (requested.size() < 155) {
            at(NOW.plusHours(++runs));
            assertThat(collector.collect(() -> true).feedsRead()).isEqualTo(30);
            assertThat(requested).hasSize(Math.min(155, runs * 30));
        }

        // 미국 145개와 일본의 한국 장르 9개·J-Pop. 첫 실행은 국내 피드와 J-Pop부터
        assertThat(runs).isEqualTo(6);
        assertThat(requested.stream().filter(feed -> feed.startsWith("jp:"))).hasSize(10);
        assertThat(order.subList(0, 18)).contains("us:" + K_POP, "jp:" + K_POP, "us:1261", "jp:1261");
        assertThat(order.subList(18, 20)).containsExactly("us:27", "jp:27");
        // 한 바퀴를 돌면 가장 먼저 읽은 피드로 돌아옴
        assertThat(order.subList(155, 180)).containsExactlyElementsOf(order.subList(0, 25));
    }

    @Test
    void 피드_하나가_계속_실패해도_다음_실행은_그_뒤의_피드부터_읽는다() {
        when(feedClient.fetchTopArtists("us", K_POP)).thenThrow(new ResourceAccessException("down"));
        when(wikidataClient.findKoreanArtists()).thenReturn(List.of(new KoreanArtist(963010, "소유", MBID)));

        Result failed = collector.collect(() -> true);

        assertThat(failed.interrupted()).isTrue();
        assertThat(failed.feedsRead()).isZero();
        assertThat(failed.feedsLeft()).isEqualTo(30);
        // 피드가 막혀도 위키데이터 후보는 들어옴
        assertThat(failed.added()).isEqualTo(1);

        at(NOW.plusMinutes(30));
        Result resumed = collector.collect(() -> true);
        assertThat(resumed.interrupted()).isFalse();
        assertThat(resumed.feedsRead()).isEqualTo(30);
        verify(feedClient, times(1)).fetchTopArtists("us", K_POP);
    }

    @Test
    void 위키데이터는_한_달에_한_번만_읽고_이미_아는_후보에는_국내_여부와_MBID만_보탠다() {
        when(feedClient.fetchTopArtists("us", 1136)).thenReturn(List.of(new FeedArtist(963020, "Soyou")));
        collectAllFeeds();
        assertThat(candidate(963020)).containsEntry("domestic", false).containsEntry("musicbrainz_id", null);
        when(wikidataClient.findKoreanArtists()).thenReturn(List.of(new KoreanArtist(963020, "소유", MBID),
                new KoreanArtist(963021, "새 가수", null)));

        at(NOW.plusDays(40));
        assertThat(collector.collect(() -> true).added()).isEqualTo(1);

        assertThat(candidate(963020)).containsEntry("name", "Soyou").containsEntry("domestic", true)
                .containsEntry("origin", "GENRE_FEED").containsEntry("musicbrainz_id", MBID);
        assertThat(candidate(963021)).containsEntry("origin", "WIKIDATA").containsEntry("domestic", true);

        reset(wikidataClient);
        at(NOW.plusDays(69));
        collector.collect(() -> true);
        verify(wikidataClient, never()).findKoreanArtists();
        at(NOW.plusDays(71));
        collector.collect(() -> true);
        verify(wikidataClient).findKoreanArtists();
    }

    @Test
    void 위키데이터가_실패하면_읽은_시각을_남기지_않아_다음_실행에서_다시_읽는다() {
        when(wikidataClient.findKoreanArtists()).thenThrow(new ResourceAccessException("down"));

        assertThat(collector.collect(() -> true).interrupted()).isTrue();
        assertThat(collector.collect(() -> true).interrupted()).isTrue();

        verify(wikidataClient, times(2)).findKoreanArtists();
    }

    @Test
    void 시간이_다_되면_다음_조회를_시작하지_않고_읽은_것은_저장한다() {
        when(feedClient.fetchTopArtists(anyString(), anyInt())).thenReturn(List.of(new FeedArtist(963030, "가수")));
        AtomicInteger remaining = new AtomicInteger(2);

        Result result = collector.collect(() -> remaining.getAndDecrement() > 0);

        assertThat(result.feedsRead()).isEqualTo(2);
        assertThat(result.feedsLeft()).isEqualTo(28);
        assertThat(result.interrupted()).isFalse();
        verify(feedClient, times(2)).fetchTopArtists(anyString(), anyInt());
        verify(wikidataClient, never()).findKoreanArtists();
        assertThat(candidate(963030)).containsEntry("status", "PENDING");
    }

    @Test
    void 곡이_모자란_후보는_90일_뒤에_거른_후보는_허용한_뒤에_다시_차례가_온다() {
        long few = pending(963040, NOW.minusDays(100));
        long name = pending(963041, NOW.minusDays(100));
        long gone = pending(963042, NOW.minusDays(100));
        repository.reject(few, CandidateRejectReason.TOO_FEW_SONGS, NOW.minusDays(90));
        repository.reject(name, CandidateRejectReason.NAME, NOW.minusDays(100));
        for (int i = 0; i < 3; i++) {
            repository.recordMiss(gone, 3, NOW.minusDays(50));
        }

        assertThat(due(NOW.minusDays(90), List.of())).isEmpty();
        assertThat(due(NOW.minusDays(90).plusSeconds(1), List.of())).containsExactly(963040L);
        assertThat(due(NOW.minusDays(90), List.of(963041L))).containsExactly(963041L);
        assertThat(candidate(963042)).containsEntry("status", "REJECTED").containsEntry("reject_reason", "NOT_FOUND");
    }

    @Test
    void 응답에서_빠진_후보는_맨_뒤로_미루고_다시_나오면_빠진_횟수를_지운다() {
        long missed = pending(963050, NOW.minusDays(3));
        pending(963051, NOW.minusDays(2));
        repository.recordMiss(missed, 3, NOW);

        assertThat(due(NOW, List.of())).containsExactly(963051L, 963050L);
        assertThat(candidate(963050)).containsEntry("status", "PENDING").containsEntry("miss_count", 1);

        repository.accept(missed, NOW);
        assertThat(candidate(963050)).containsEntry("status", "ACCEPTED").containsEntry("miss_count", 0);
        registrar.registerArtist(963051L, "그 사이 등록된 가수");
        assertThat(due(NOW, List.of())).isEmpty();
    }

    @Test
    void 직접_고른_명단은_실행할_때마다_읽어_아직_모르는_팀만_후보로_넣는다() {
        registrar.registerArtist(963060L, "이미 있는 가수");
        jdbc.update("INSERT INTO artist_candidates (itunes_artist_id, name, origin, domestic, found_at) "
                + "VALUES (963061, 'Known', 'GENRE_FEED', FALSE, LOCALTIMESTAMP)");
        when(pickedArtists.artists()).thenReturn(List.of(new PickedArtist(963060, "이미 있는 가수", true),
                new PickedArtist(963061, "아는 후보", true), new PickedArtist(963062, "Big Thief", false)));

        assertThat(collector.collect(() -> false).added()).isEqualTo(1);
        assertThat(collector.collect(() -> false).added()).isZero();

        assertThat(candidate(963062)).containsEntry("origin", "PICKED").containsEntry("domestic", false)
                .containsEntry("status", "PENDING");
        assertThat(candidate(963061)).containsEntry("origin", "GENRE_FEED").containsEntry("domestic", true);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM artist_candidates", Long.class)).isEqualTo(2);
    }

    @Test
    void 세_곳_이상의_목록에_나왔지만_아직_모르는_이름만_많이_나온_순으로_찾는다() {
        List<Long> owners = owners(4);
        similar(owners, 4, 1, mbid(1), "네 번");
        similar(owners, 3, 2, mbid(2), "세 번");
        similar(owners, 2, 3, mbid(3), "두 번");
        similar(owners, 4, 4, mbid(4), "이미 후보");
        similar(owners, 4, 5, mbid(5), "이미 등록");
        pending(963070, NOW);
        jdbc.update("UPDATE artist_candidates SET musicbrainz_id = ? WHERE itunes_artist_id = 963070", mbid(4));
        registrar.registerArtist(963071L, "이미 등록");
        jdbc.update("UPDATE artists SET musicbrainz_id = ?, mbid_source = 'WIKIDATA' WHERE itunes_artist_id = 963071",
                mbid(5));

        assertThat(repository.findUnlinkedNames(3, 10)).containsExactly(new UnlinkedName(mbid(1), "네 번"),
                new UnlinkedName(mbid(2), "세 번"));
        assertThat(repository.findUnlinkedNames(3, 1)).hasSize(1);
    }

    @Test
    void 이름만_있던_해외_팀은_후보로_넣고_한국_팀과_이름이_다른_팀은_건드리지_않는다() {
        List<Long> owners = owners(3);
        similar(owners, 3, 1, mbid(1), "Big Thief");
        similar(owners, 3, 2, mbid(2), "한국 가수");
        similar(owners, 3, 3, mbid(3), "아는 한국 후보");
        similar(owners, 3, 4, mbid(4), "Tom  Waits");
        similar(owners, 3, 5, mbid(5), "다른 이름");
        similar(owners, 3, 6, mbid(6), "못 찾는 팀");
        pending(963082, NOW);
        registrar.registerArtist(963083L, "Tom Waits");
        registrar.registerArtist(963084L, "이름이 다른 가수");
        when(wikidataClient.findAppleArtists(any())).thenReturn(Map.of(
                mbid(1), new AppleArtist(963080, false), mbid(2), new AppleArtist(963081, true),
                mbid(3), new AppleArtist(963082, true), mbid(4), new AppleArtist(963083, false),
                mbid(5), new AppleArtist(963084, false)));

        assertThat(nameResolver.resolve(() -> true)).isEqualTo(new SimilarNameResolver.Result(6, 1, 1, false));

        assertThat(candidate(963080)).containsEntry("origin", "SIMILAR").containsEntry("name", "Big Thief")
                .containsEntry("domestic", false).containsEntry("musicbrainz_id", mbid(1));
        assertThat(candidate(963082)).containsEntry("origin", "GENRE_FEED").containsEntry("musicbrainz_id", mbid(3));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM artist_candidates", Long.class)).isEqualTo(2);
        assertThat(mbidOf(963083)).isEqualTo(mbid(4) + ":WIKIDATA");
        assertThat(mbidOf(963084)).isNull();
    }

    @Test
    void 등록된_아티스트가_같은_MBID를_쓰고_있으면_다른_아티스트에_채우지_않는다() {
        registrar.registerArtist(963090L, "같은 이름");
        registrar.registerArtist(963091L, "같은 이름");
        List<UnlinkedName> names = List.of(new UnlinkedName(mbid(1), "같은 이름"));

        assertThat(writer.saveSimilarNames(names, Map.of(mbid(1), new AppleArtist(963090, false)), NOW))
                .isEqualTo(new SimilarNamesSaved(0, 1));
        assertThat(writer.saveSimilarNames(names, Map.of(mbid(1), new AppleArtist(963091, false)), NOW))
                .isEqualTo(new SimilarNamesSaved(0, 0));

        assertThat(mbidOf(963090)).isEqualTo(mbid(1) + ":WIKIDATA");
        assertThat(mbidOf(963091)).isNull();
    }

    @Test
    void 이름_조회가_실패하면_읽은_시각을_남기지_않아_다음_실행에서_다시_묻는다() {
        similar(owners(3), 3, 1, mbid(1), "Big Thief");
        when(wikidataClient.findAppleArtists(any())).thenThrow(new ResourceAccessException("down"))
                .thenReturn(Map.of());

        assertThat(nameResolver.resolve(() -> true).interrupted()).isTrue();
        assertThat(repository.findSourceChecks()).doesNotContainKey(SimilarNameResolver.SOURCE);
        assertThat(nameResolver.resolve(() -> true).asked()).isEqualTo(1);
        assertThat(repository.findSourceChecks()).containsEntry(SimilarNameResolver.SOURCE, NOW);
        assertThat(nameResolver.resolve(() -> true).asked()).isZero();
        verify(wikidataClient, times(2)).findAppleArtists(any());
    }

    // 비슷한 아티스트 목록을 가진 아티스트
    private List<Long> owners(int count) {
        List<Long> ids = new ArrayList<>();
        for (long itunesArtistId = 963901; itunesArtistId < 963901 + count; itunesArtistId++) {
            registrar.registerArtist(itunesArtistId, "목록 주인 " + itunesArtistId);
            ids.add(jdbc.queryForObject("SELECT id FROM artists WHERE itunes_artist_id = ?", Long.class,
                    itunesArtistId));
        }
        return ids;
    }

    private void similar(List<Long> owners, int mentions, int position, String mbid, String name) {
        owners.subList(0, mentions).forEach(owner -> jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score)
                VALUES (?, ?, ?, ?, 10)
                """, owner, position, mbid, name));
    }

    private static String mbid(int number) {
        return "00000000-0000-4000-8000-%012d".formatted(number);
    }

    private String mbidOf(long itunesArtistId) {
        return jdbc.queryForObject("SELECT musicbrainz_id || ':' || mbid_source FROM artists "
                + "WHERE itunes_artist_id = ?", String.class, itunesArtistId);
    }

    private void collectAllFeeds() {
        for (int run = 0; run < 6; run++) {
            at(NOW.plusHours(run));
            collector.collect(() -> true);
        }
    }

    private List<Long> due(LocalDateTime tooFewSongsBefore, List<Long> allowed) {
        return repository.findDue(true, tooFewSongsBefore, allowed, 10).stream()
                .map(DueCandidate::itunesArtistId)
                .toList();
    }

    private long pending(long itunesArtistId, LocalDateTime foundAt) {
        return jdbc.queryForObject("""
                INSERT INTO artist_candidates (itunes_artist_id, name, origin, domestic, found_at)
                VALUES (?, '후보', 'GENRE_FEED', TRUE, ?) RETURNING id
                """, Long.class, itunesArtistId, Timestamp.valueOf(foundAt));
    }

    private Map<String, Object> candidate(long itunesArtistId) {
        return jdbc.queryForMap("""
                SELECT name, origin, domestic, musicbrainz_id, status, reject_reason, CAST(miss_count AS INTEGER) AS miss_count
                FROM artist_candidates WHERE itunes_artist_id = ?
                """, itunesArtistId);
    }

    private void at(LocalDateTime now) {
        Instant instant = now.atZone(SEOUL).toInstant();
        when(clock.instant()).thenReturn(instant);
        when(clock.getZone()).thenReturn(SEOUL);
    }
}
