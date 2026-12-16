package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.ChartRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.DigTrackRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.DomesticMateRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.LinkRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Candidate;
import io.github.haengguk.wavespace.services.DigCandidateFinder.DigContext;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Seed;
import io.github.haengguk.wavespace.services.DigCandidateFinder.SeedSet;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.LongStream;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 후보 목록의 순서와 근거. 아티스트마다 대표곡 하나이고 곡 번호는 아티스트 번호와 같음
class DigCandidateFinderTests {

    private static final long USER_ID = 1L;
    private static final DigContext CONTEXT = new DigContext(USER_ID, LocalDateTime.of(2026, 12, 16, 21, 0));
    private static final Seed RATED = new Seed(1L, 1L, "평가한 가수", DigSeedKind.RATING, new BigDecimal("4.5"));
    private static final Seed SAVED = new Seed(2L, 2L, "담은 가수", DigSeedKind.DIG_SAVE, null);
    private static final Seed FOREIGN = new Seed(3L, 3L, "해외 가수", DigSeedKind.PICK, null);

    private final DigCandidateRepository repository = mock(DigCandidateRepository.class);

    @BeforeEach
    void setUp() {
        when(repository.findDigTracks(anyCollection(), anyLong(), any())).thenAnswer(invocation -> {
            Collection<Long> artists = invocation.getArgument(0);
            return artists.stream().sorted().map(id -> new DigTrackRow(id, 1, song(id))).toList();
        });
    }

    @Test
    void 비슷한_아티스트는_열_번째까지와_그_뒤를_나눠_따로_조회한다() {
        when(repository.findLinks(anyCollection(), anyInt())).thenReturn(Stream.concat(
                links(RATED, 100, 1, 30), links(SAVED, 200, 1, 30)).toList());

        List<Supplier<List<Candidate>>> tiers = finder(30).similarArtists(CONTEXT, seeds(RATED, SAVED), 0.5);

        // 두 시드의 가까운 10명씩을 함께 섞고, 시드별로 나누지 않음
        List<Long> near = artists(tiers.get(0).get());
        assertThat(near).hasSize(20).allMatch(id -> id % 100 <= 10).anyMatch(id -> id < 200).anyMatch(id -> id > 200)
                .isNotEqualTo(near.stream().sorted().toList());
        // 먼 순위의 곡은 달라고 할 때만 조회
        verify(repository, times(1)).findDigTracks(anyCollection(), anyLong(), any());
        assertThat(artists(tiers.get(1).get())).hasSize(40).allMatch(id -> id % 100 > 10);
    }

    @Test
    void 두_시드와_이어진_아티스트는_가까운_순위로_이어진_시드를_근거로_하고_앞쪽에_둔다() {
        LinkRow farFromRated = new LinkRow(RATED.artistId(), 300L, 300L, "FOUND", 15);
        LinkRow nearToSaved = new LinkRow(SAVED.artistId(), 300L, 300L, "FOUND", 3);
        when(repository.findLinks(anyCollection(), anyInt())).thenReturn(Stream.concat(
                links(RATED, 100, 11, 5), Stream.of(farFromRated, nearToSaved)).toList());

        List<Supplier<List<Candidate>>> tiers = finder(30).similarArtists(CONTEXT, seeds(RATED, SAVED), 0.5);

        assertThat(tiers.get(0).get()).singleElement().satisfies(candidate -> {
            assertThat(artists(List.of(candidate))).containsExactly(300L);
            assertThat(candidate.reason().seedArtist().name()).isEqualTo("담은 가수");
            assertThat(candidate.reason().seedKind()).isEqualTo(DigSeedKind.DIG_SAVE);
        });
        assertThat(artists(tiers.get(1).get())).hasSize(5).doesNotContain(300L);
    }

    @Test
    void 몇_번째까지_읽을지는_설정을_따른다() {
        finder(12).similarArtists(CONTEXT, seeds(RATED), 0.5);

        verify(repository).findLinks(anyCollection(), eq(12));
    }

    @Test
    void 국내_후보는_담은_시드부터이고_한_시드에서는_비슷한_아티스트_레이블_장르_순이다() {
        domestic(RATED, SAVED);
        when(repository.findDomesticItunesArtistIds(eq(Set.of(901L, 902L)), anyCollection())).thenReturn(Set.of(901L));
        mates(new DomesticMateRow(SAVED.artistId(), 910L, "레이블", "LABEL"));
        genres(Map.of(1L, List.of("Korean Rock"), 2L, List.of("Korean Rock")));
        when(repository.findUnknownDomesticGenreSongs(anyLong(), anyCollection(), anyCollection(), anyCollection(), any(),
                anyString(), anyInt()))
                .thenReturn(List.of(new ChartRow(song(920), "Korean Rock")));

        List<Iterable<Candidate>> pools = finder(30).domesticPools(CONTEXT, seeds(RATED, SAVED, FOREIGN),
                List.of(similarTo(RATED, 901), similarTo(RATED, 902), similarTo(FOREIGN, 903)), 0.5, null);

        assertThat(pools).hasSize(2);
        List<Candidate> saved = candidates(pools.get(0));
        assertThat(artists(saved)).containsExactly(910L, 920L);
        assertThat(saved).extracting(Candidate::source).containsExactly(DigSource.LABEL_MATE, DigSource.GENRE_CATALOG);
        assertThat(saved).allMatch(candidate -> candidate.reason().seedKind() == DigSeedKind.DIG_SAVE);
        List<Candidate> rated = candidates(pools.get(1));
        assertThat(artists(rated)).containsExactly(901L, 920L);
        assertThat(rated.get(0).source()).isEqualTo(DigSource.SIMILAR_ARTIST);
        assertThat(rated.get(1).reason().rating()).isEqualByComparingTo("4.5");
    }

    @Test
    void 시드가_여럿이어도_단계마다_한_번만_조회하고_앞_단계에서_끝나면_뒤_단계는_조회하지_않는다() {
        List<Seed> seeds = LongStream.rangeClosed(1, 10)
                .mapToObj(id -> new Seed(id, id, "국내 " + id, DigSeedKind.DIG_SAVE, null)).toList();
        domestic(seeds.toArray(Seed[]::new));
        when(repository.findDomesticLabelMates(anyLong(), anyCollection(), anyCollection(), anyCollection(),
                anyCollection(), any(), anyString(), anyInt())).thenAnswer(invocation -> {
            Collection<Long> ids = invocation.getArgument(1);
            return ids.stream().map(id -> new DomesticMateRow(id, 900 + id, "레이블", "LABEL")).toList();
        });

        List<Iterable<Candidate>> pools = finder(30).domesticPools(CONTEXT, seeds(seeds.toArray(Seed[]::new)), List.of(), 0.5, null);
        // 국내 몫이 두 장이면 네 명까지만 씀
        assertThat(pools).hasSize(4);
        pools.forEach(pool -> assertThat(pool.iterator().next().source()).isEqualTo(DigSource.LABEL_MATE));

        verify(repository, never()).findUnknownDomesticGenreSongs(anyLong(), anyCollection(), anyCollection(),
                anyCollection(), any(), anyString(), anyInt());

        pools.forEach(DigCandidateFinderTests::candidates);

        verify(repository, times(1)).findDomesticLabelMates(anyLong(), anyCollection(), anyCollection(),
                anyCollection(), anyCollection(), any(), anyString(), anyInt());
        verify(repository, times(1)).findGenresByArtist(anyCollection());
        verify(repository, times(1)).findUnknownDomesticGenreSongs(anyLong(), anyCollection(), anyCollection(),
                anyCollection(), any(), anyString(), anyInt());
    }

    @Test
    void 이름이_없는_장르와_고르지_않은_장르는_국내_같은_장르로_찾지_않는다() {
        domestic(RATED);
        genres(Map.of(1L, List.of("Korean Rock", "Holiday", "Worldwide", "Rock")));

        finder(30).domesticPools(CONTEXT, seeds(RATED), List.of(), 0.5, null)
                .forEach(DigCandidateFinderTests::candidates);
        finder(30).domesticPools(CONTEXT, seeds(RATED), List.of(), 0.5, PreferredGenre.ROCK)
                .forEach(DigCandidateFinderTests::candidates);
        finder(30).domesticPools(CONTEXT, seeds(RATED), List.of(), 0.5, PreferredGenre.HIPHOP)
                .forEach(DigCandidateFinderTests::candidates);

        ArgumentCaptor<Collection<String>> names = ArgumentCaptor.captor();
        verify(repository, times(3)).findUnknownDomesticGenreSongs(anyLong(), names.capture(), anyCollection(),
                anyCollection(), any(), anyString(), anyInt());
        assertThat(names.getAllValues().get(0)).contains("korean rock", "rock", "록")
                .doesNotContain("holiday", "worldwide");
        // 한국 록은 록의 하위 장르라 록을 고른 판에도 남음
        assertThat(names.getAllValues().get(1)).contains("korean rock", "rock", "록")
                .doesNotContain("holiday", "worldwide");
        assertThat(names.getAllValues().get(2)).isEmpty();
    }

    private static SeedSet seeds(Seed... forSimilar) {
        return new SeedSet(List.of(forSimilar), List.of(), Set.of());
    }

    private void domestic(Seed... seeds) {
        when(repository.findDomesticItunesArtistIds(anyCollection(), anyCollection()))
                .thenReturn(Stream.of(seeds).map(Seed::itunesArtistId).collect(Collectors.toSet()));
    }

    private void mates(DomesticMateRow... rows) {
        when(repository.findDomesticLabelMates(anyLong(), anyCollection(), anyCollection(), anyCollection(),
                anyCollection(), any(), anyString(), anyInt())).thenReturn(List.of(rows));
    }

    private void genres(Map<Long, List<String>> genres) {
        when(repository.findGenresByArtist(anyCollection())).thenReturn(genres);
    }

    private static Candidate similarTo(Seed seed, long artistId) {
        return new Candidate(DigSource.SIMILAR_ARTIST, List.of(song(artistId)),
                DigReasonDto.ofSeed(seed.ref(), seed.kind(), seed.rating()));
    }

    private static List<Candidate> candidates(Iterable<Candidate> pool) {
        List<Candidate> candidates = new ArrayList<>();
        pool.forEach(candidates::add);
        return candidates;
    }

    private DigCandidateFinder finder(int similarLinkLimit) {
        return new DigCandidateFinder(repository, mock(TasteProperties.class),
                new DigPreferenceProperties(4, 2, 90, 2, 2, 90, 30, true),
                new DigSessionProperties(0.5, 0.2, 0.4, 0.7, List.of(), List.of(), similarLinkLimit, 2, true));
    }

    // 시드와 rank번째부터 이어진 아티스트 count명. 번호는 base + 순위
    private static Stream<LinkRow> links(Seed seed, long base, int rank, int count) {
        return IntStream.range(rank, rank + count)
                .mapToObj(nth -> new LinkRow(seed.artistId(), base + nth, base + nth, "FOUND", nth));
    }

    private static SongRef song(long id) {
        return new SongRef(id, "곡 " + id, "가수 " + id, id, "Rock");
    }

    private static List<Long> artists(List<Candidate> candidates) {
        return candidates.stream().map(candidate -> candidate.songs().get(0).itunesArtistId()).toList();
    }
}
