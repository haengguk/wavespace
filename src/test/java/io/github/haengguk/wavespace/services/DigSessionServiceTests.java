package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.dto.DigReasonDto.ArtistRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.LabelRef;
import io.github.haengguk.wavespace.dto.DigSessionResponseDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSessionStatus;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Candidate;
import io.github.haengguk.wavespace.services.DigCandidateFinder.SeedArtistCandidates;
import io.github.haengguk.wavespace.services.DigCandidateFinder.SeedSet;
import io.github.haengguk.wavespace.services.DigSessionService.Pick;
import io.github.haengguk.wavespace.services.PreviewService.SongPreviews;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.IntStream;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 몫 채우기. 미리듣기 확인 없이 고른 곡을 그대로 돌려주는 주간 디깅 고르기로 확인. 곡 번호가 곧 아티스트 번호
class DigSessionServiceTests {

    private static final long USER_ID = 1L;
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-14T00:00:00Z"), ClockConfig.SERVICE_ZONE);
    private static final LocalDate WEEK = LocalDate.of(2026, 12, 14);

    private final DigCandidateFinder finder = mock(DigCandidateFinder.class);
    private final DigSessionProperties properties = mock(DigSessionProperties.class);

    // 비슷한 아티스트는 평가 쪽 10장 뒤에 담기 쪽 3장. 다른 출처는 자기 몫을 채울 만큼 넉넉함
    @BeforeEach
    void setUp() {
        when(finder.seeds(any())).thenReturn(new SeedSet(List.of(), List.of(), Set.of()));
        when(finder.judgedKeys(any())).thenReturn(Set.of());
        when(finder.restingArtistIds(any())).thenReturn(Set.of());
        List<Candidate> similar = new ArrayList<>(seeded(100, 10, DigSeedKind.RATING));
        similar.addAll(seeded(200, 3, DigSeedKind.DIG_SAVE));
        when(finder.similarArtists(any(), any(), anyDouble())).thenReturn(List.of(() -> similar));
        when(finder.recentFriendRatings(any(), any(), anyInt())).thenReturn(plain(DigSource.FRIEND_RATING, 300, 10));
        when(finder.knownArtists(any(), anyList(), anyDouble())).thenReturn(plain(DigSource.KNOWN_ARTIST, 400, 10));
        when(finder.listNeighbors(any())).thenReturn(plain(DigSource.LIST_NEIGHBOR, 500, 10));
        when(finder.tasteNeighbors(any())).thenReturn(plain(DigSource.TASTE_NEIGHBOR, 600, 10));
        when(finder.restrict(any(), any(), any())).thenReturn(plain(DigSource.GENRE_TOP, 700, 10));
    }

    @Test
    void 비슷한_아티스트_몫은_그대로_두고_그_안에서_담기_쪽을_최소_장수만큼_먼저_채운다() {
        List<Pick> picks = pickWeekly(preferences(4, 2));

        assertThat(picks).hasSize(15);
        assertThat(count(picks, DigSource.SIMILAR_ARTIST)).isEqualTo(5);
        assertThat(savedSongs(picks)).containsExactlyInAnyOrder(200L, 201L);
        // 담기 쪽 풀은 같은 목록에서 걸러 쓰므로 후보 조회는 한 번
        verify(finder, times(1)).similarArtists(any(), any(), anyDouble());
    }

    @Test
    void 최소_장수가_비슷한_아티스트_몫보다_크면_몫까지만_채우고_0이면_보장하지_않는다() {
        List<Pick> all = pickWeekly(preferences(4, 9));
        assertThat(count(all, DigSource.SIMILAR_ARTIST)).isEqualTo(5);
        assertThat(savedSongs(all)).hasSize(3);

        assertThat(savedSongs(pickWeekly(preferences(4, 0)))).isEmpty();
    }

    @Test
    void 담기_전용_자리를_끄면_최소_장수도_적용하지_않는다() {
        List<Pick> picks = pickWeekly(preferences(0, 2));

        assertThat(count(picks, DigSource.SIMILAR_ARTIST)).isEqualTo(5);
        assertThat(savedSongs(picks)).isEmpty();
    }

    @ParameterizedTest
    @CsvSource({"0,0", "1,1", "2,2", "10,2"})
    void 국내_몫은_국내_시드_수와_설정값_중_작은_만큼이고_비슷한_아티스트_자리를_늘리지_않는다(int domesticSeeds, int expected) {
        when(properties.domesticCards()).thenReturn(2);
        domesticPools(IntStream.range(0, domesticSeeds)
                .mapToObj(index -> domestic(1000 + index * 10L, 5, DigSeedKind.RATING)).toList());

        List<Pick> picks = pickWeekly(preferences(4, 2));

        assertThat(picks).hasSize(15);
        assertThat(count(picks, DigSource.LABEL_MATE)).isEqualTo(expected);
        assertThat(count(picks, DigSource.SIMILAR_ARTIST)).isEqualTo(5 - expected);
        // 국내 몫이 평가 쪽 카드뿐이면 담기 쪽 두 장은 비슷한 아티스트에서 그대로 채움
        assertThat(savedSongs(picks)).containsExactlyInAnyOrder(200L, 201L);
    }

    @Test
    void 국내_몫은_시드마다_한_장씩_먼저_쓰고_후보가_없는_시드의_자리만_다른_시드가_더_쓴다() {
        when(properties.domesticCards()).thenReturn(2);
        domesticPools(List.of(domestic(1000, 5, DigSeedKind.RATING), domestic(1010, 5, DigSeedKind.RATING)));
        assertThat(songs(pickWeekly(preferences(4, 2)))).contains(1000L, 1010L).doesNotContain(1001L, 1011L);

        domesticPools(List.of(List.of(), domestic(1010, 5, DigSeedKind.RATING)));
        assertThat(songs(pickWeekly(preferences(4, 2)))).contains(1010L, 1011L);

        // 국내 후보가 하나도 없으면 자리는 비슷한 아티스트에게 돌아감
        domesticPools(List.of(List.of(), List.of()));
        assertThat(count(pickWeekly(preferences(4, 2)), DigSource.SIMILAR_ARTIST)).isEqualTo(5);
    }

    @ParameterizedTest
    @CsvSource({"1,1", "2,0"})
    void 국내_몫에서_나온_담은_시드의_카드도_담기_쪽_최소_장수에_센다(int savedPools, int savedSimilar) {
        when(properties.domesticCards()).thenReturn(2);
        domesticPools(IntStream.range(0, 2).mapToObj(index -> domestic(1000 + index * 10L, 1,
                index < savedPools ? DigSeedKind.DIG_SAVE : DigSeedKind.RATING)).toList());

        List<Pick> picks = pickWeekly(preferences(4, 2));

        assertThat(count(picks, DigSource.LABEL_MATE)).isEqualTo(2);
        assertThat(savedSongs(picks)).hasSize(2);
        assertThat(savedSongs(picks)).filteredOn(id -> id >= 200 && id < 300).hasSize(savedSimilar);
    }

    @Test
    void 국내_몫이_0이면_국내_시드를_찾지_않는다() {
        when(properties.domesticCards()).thenReturn(0);

        pickWeekly(preferences(4, 2));

        verify(finder, never()).domesticPools(any(), any(), anyList(), anyDouble(), any());
    }

    @ParameterizedTest
    @CsvSource({"0,3", "2,1", "9,0"})
    void 하위_장르가_같은_아티스트는_장르_인기곡_자리를_먼저_쓰고_모자란_만큼_장르_인기곡이_채운다(int subgenreArtists,
            int genreTop) {
        when(properties.subgenreEnabled()).thenReturn(true);
        // 취향 이웃이 없어 장르 자리는 원래 한 장에 넘겨받은 두 장을 더해 세 장
        when(finder.tasteNeighbors(any())).thenReturn(List.of());
        when(finder.subgenreArtists(any(), any(), anyDouble(), any()))
                .thenReturn(plain(DigSource.SUBGENRE_ARTIST, 2000, subgenreArtists));

        List<Pick> picks = pickWeekly(preferences(4, 2));

        assertThat(picks).hasSize(15);
        assertThat(count(picks, DigSource.SUBGENRE_ARTIST)).isEqualTo(3 - genreTop);
        assertThat(count(picks, DigSource.GENRE_TOP)).isEqualTo(genreTop);
        assertThat(count(picks, DigSource.SIMILAR_ARTIST)).isEqualTo(5);
    }

    @Test
    void 하위_장르_카드를_끄면_후보를_찾지_않는다() {
        pickWeekly(preferences(4, 2));

        verify(finder, never()).subgenreArtists(any(), any(), anyDouble(), any());
    }

    @Test
    void 쉬는_아티스트는_어느_출처에서도_건너뛰고_그_몫은_같은_출처의_다른_아티스트가_채운다() {
        when(finder.restingArtistIds(any())).thenReturn(Set.of(100L, 200L, 300L, 400L));

        List<Pick> picks = pickWeekly(preferences(4, 2));

        assertThat(picks).hasSize(15);
        assertThat(songs(picks)).doesNotContain(100L, 200L, 300L, 400L);
        assertThat(count(picks, DigSource.SIMILAR_ARTIST)).isEqualTo(5);
        assertThat(savedSongs(picks)).containsExactlyInAnyOrder(201L, 202L);
        assertThat(count(picks, DigSource.KNOWN_ARTIST)).isEqualTo(2);
    }

    @Test
    void 폴백까지_채워도_모자라면_쉬는_아티스트를_쓰되_여러_출처에_겹친_아티스트는_한_번만_넣는다() {
        // 나올 수 있는 곡은 차트 10곡뿐이고 그중 둘은 쉬는 아티스트. 300번은 비슷한 아티스트로도 나옴
        onlyFriendsAndCharts(List.of(), List.of(), plain(DigSource.CHART, 300, 10));
        when(finder.similarArtists(any(), any(), anyDouble()))
                .thenReturn(List.of(() -> seeded(300, 1, DigSeedKind.DIG_SAVE)));
        when(finder.restingArtistIds(any())).thenReturn(Set.of(300L, 301L));

        assertThat(songs(pickWeekly(preferences(4, 2), 15)))
                .containsExactlyInAnyOrderElementsOf(LongStream.range(300, 310).boxed().toList());
        // 다른 곡으로 자리가 차면 쉬는 아티스트는 쓰이지 않음
        assertThat(songs(pickWeekly(preferences(4, 2), 8))).doesNotContain(300L, 301L).hasSize(8);
        assertThat(songs(pickWeekly(preferences(4, 2), 9))).contains(300L).doesNotContain(301L).hasSize(9);
    }

    @Test
    void 친구_평가는_다른_출처가_모자라도_쉬는_아티스트까지_더해_4장까지만_넣는다() {
        onlyFriendsAndCharts(plain(DigSource.FRIEND_RATING, 300, 10), plain(DigSource.FRIEND_RATING, 320, 10),
                plain(DigSource.CHART, 900, 5));
        when(finder.restingArtistIds(any())).thenReturn(Set.of(300L));

        List<Pick> picks = pickWeekly(preferences(4, 2));

        assertThat(songs(picks)).containsExactlyInAnyOrder(301L, 302L, 303L, 304L, 900L, 901L, 902L, 903L, 904L);
    }

    @Test
    void 이번_주_친구_평가가_모자라면_최근_90일_평가까지_더해_4장을_채운다() {
        onlyFriendsAndCharts(plain(DigSource.FRIEND_RATING, 300, 1), plain(DigSource.FRIEND_RATING, 320, 10),
                plain(DigSource.CHART, 900, 20));

        List<Pick> picks = pickWeekly(preferences(4, 2));

        assertThat(picks).hasSize(15);
        assertThat(count(picks, DigSource.FRIEND_RATING)).isEqualTo(4);
        assertThat(songs(picks)).contains(300L, 320L, 321L, 322L);
    }

    // 곡 풀 확장이 아는 MBID로만 이은 시드도 한 번 더 모으면 연결이 늘 수 있음
    @ParameterizedTest
    @CsvSource({"true,PREPARING,1", "false,READY,0"})
    void 아티스트_시드의_연결이_덜_끝났으면_즉시_수집을_요청하고_모자란_동안_PREPARING이다(boolean unfinished,
            DigSessionStatus status, int requests) {
        Artist seed = new Artist(1L, "시드");
        ReflectionTestUtils.setField(seed, "labelsCheckedAt", LocalDateTime.of(2026, 12, 1, 0, 0));
        ArtistRepository artistRepository = mock(ArtistRepository.class);
        when(artistRepository.findByItunesArtistId(1L)).thenReturn(Optional.of(seed));
        ArtistSimilarSyncService similarSync = mock(ArtistSimilarSyncService.class);
        when(similarSync.isUnfinished(seed)).thenReturn(unfinished);
        ArtistDigTrackOnDemandService onDemand = mock(ArtistDigTrackOnDemandService.class);
        when(finder.seedArtist(any(), any(), anyDouble())).thenReturn(
                new SeedArtistCandidates(seeded(100, 2, DigSeedKind.SEED), false, List.of()));
        when(finder.seedLabelMates(any(), any(), anyDouble(), any(), any())).thenReturn(
                new SeedArtistCandidates(List.of(), false, List.of()));
        SongRepository songRepository = mock(SongRepository.class);
        Song song = new Song();
        song.setId(100L);
        song.setItunesTrackId(100L);
        when(songRepository.findAllById(any())).thenReturn(List.of(song));
        PreviewService previewService = mock(PreviewService.class);
        when(previewService.songPreviews(anyList())).thenReturn(new SongPreviews(Map.of(100L,
                new PreviewTrackResponseDto(100L, null, null, null, "preview")), false));

        DigSessionResponseDto session = new DigSessionService(finder, songRepository, artistRepository, previewService,
                onDemand, similarSync, mock(ItunesArtistResolver.class), properties, preferences(4, 2), CLOCK).getSeedSession(USER_ID, 1L, 12);

        assertThat(session.status()).isEqualTo(status);
        assertThat(session.cards()).hasSize(1);
        verify(onDemand, times(requests)).request(1L, "시드", List.of());
    }

    private List<Pick> pickWeekly(DigPreferenceProperties preferences) {
        return pickWeekly(preferences, 15);
    }

    private List<Pick> pickWeekly(DigPreferenceProperties preferences, int size) {
        return new DigSessionService(finder, mock(SongRepository.class), mock(ArtistRepository.class),
                mock(PreviewService.class), mock(ArtistDigTrackOnDemandService.class),
                mock(ArtistSimilarSyncService.class), mock(ItunesArtistResolver.class), properties, preferences, CLOCK)
                .pickWeekly(USER_ID, WEEK, Set.of(), size);
    }

    // 다른 출처에는 낼 곡이 없는 상태. thisWeek은 지난 7일, last90Days는 최근 90일 친구 평가
    private void onlyFriendsAndCharts(List<Candidate> thisWeek, List<Candidate> last90Days, List<Candidate> charts) {
        when(finder.recentFriendRatings(any(), any(), anyInt())).thenReturn(thisWeek);
        when(finder.tasteFriendRatings(any(), any())).thenReturn(last90Days);
        when(finder.charts(any())).thenReturn(charts);
        when(finder.similarArtists(any(), any(), anyDouble())).thenReturn(List.of());
        when(finder.knownArtists(any(), anyList(), anyDouble())).thenReturn(List.of());
        when(finder.listNeighbors(any())).thenReturn(List.of());
        when(finder.tasteNeighbors(any())).thenReturn(List.of());
        when(finder.restrict(any(), any(), any())).thenReturn(List.of());
    }

    private void domesticPools(List<List<Candidate>> pools) {
        when(finder.domesticPools(any(), any(), anyList(), anyDouble(), any())).thenReturn(List.copyOf(pools));
    }

    private static List<Candidate> domestic(long firstId, int count, DigSeedKind kind) {
        return candidates(DigSource.LABEL_MATE, firstId, count,
                DigReasonDto.ofSeedLabel(new ArtistRef("국내 시드", 2L), kind, null, new LabelRef("레이블", "LABEL")));
    }

    private static DigPreferenceProperties preferences(int savedSeeds, int savedMinCards) {
        return new DigPreferenceProperties(savedSeeds, 2, 90, savedMinCards, 2, 90, 30, true);
    }

    private static List<Candidate> seeded(long firstId, int count, DigSeedKind kind) {
        DigReasonDto reason = DigReasonDto.ofSeed(new ArtistRef("시드", 1L), kind, null);
        return candidates(DigSource.SIMILAR_ARTIST, firstId, count, reason);
    }

    private static List<Candidate> plain(DigSource source, long firstId, int count) {
        return candidates(source, firstId, count, DigReasonDto.ofGenre(null));
    }

    private static List<Candidate> candidates(DigSource source, long firstId, int count, DigReasonDto reason) {
        return LongStream.range(firstId, firstId + count)
                .mapToObj(id -> new Candidate(source, List.of(song(id)), reason))
                .toList();
    }

    private static SongRef song(long id) {
        return new SongRef(id, "곡 " + id, "가수 " + id, id, "Rock");
    }

    private static long count(List<Pick> picks, DigSource source) {
        return picks.stream().filter(pick -> pick.source() == source).count();
    }

    private static List<Long> songs(List<Pick> picks) {
        return picks.stream().map(pick -> pick.song().songId()).toList();
    }

    private static List<Long> savedSongs(List<Pick> picks) {
        return picks.stream()
                .filter(pick -> pick.reason().seedKind() == DigSeedKind.DIG_SAVE)
                .map(pick -> pick.song().songId())
                .toList();
    }
}
