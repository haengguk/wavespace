package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SavedSeedRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SeedRow;
import io.github.haengguk.wavespace.services.DigCandidateFinder.DigContext;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Seed;
import io.github.haengguk.wavespace.services.DigCandidateFinder.SeedSet;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

// 평가 쪽과 담은 쪽 시드의 자리 나누기와 쉬기 설정. 평가 쪽 아티스트는 1번대, 담은 쪽은 100번대 번호이고 목록은 최근 순
class DigSeedSelectionTests {

    private static final long USER_ID = 1L;
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 15, 21, 0);

    private static final int SIMILAR_LINK_LIMIT = 27;

    private final DigCandidateRepository repository = mock(DigCandidateRepository.class);
    private final DigSessionProperties properties = mock(DigSessionProperties.class);

    @BeforeEach
    void setUp() {
        when(properties.similarLinkLimit()).thenReturn(SIMILAR_LINK_LIMIT);
    }

    @Test
    void 평가와_담기가_모두_넉넉하면_평가_6명_뒤에_최근에_담은_2명과_여러_곡을_담은_2명이_온다() {
        rated(LongStream.rangeClosed(1, 10).toArray());
        saved(usable(101, 1), usable(102, 1), usable(103, 1), usable(104, 2), usable(105, 5), usable(106, 3));

        SeedSet seeds = seeds(4, 2);

        assertThat(ids(seeds.forSimilar())).containsExactly(1L, 2L, 3L, 4L, 5L, 6L, 101L, 102L, 105L, 106L);
        assertThat(ids(seeds.forKnown())).isEqualTo(ids(seeds.forSimilar()));
        assertThat(seeds.forSimilar().subList(6, 10)).allSatisfy(seed -> {
            assertThat(seed.kind()).isEqualTo(DigSeedKind.DIG_SAVE);
            assertThat(seed.rating()).isNull();
        });
        assertThat(seeds.forSimilar().get(0).rating()).isEqualByComparingTo("4.5");
    }

    @Test
    void 한쪽이_모자라면_다른_쪽이_빈자리를_채우고_평가_쪽이_늘_앞에_온다() {
        rated(LongStream.rangeClosed(1, 10).toArray());
        saved(usable(101, 1));
        assertThat(ids(seeds(4, 2).forSimilar())).containsExactly(1L, 2L, 3L, 4L, 5L, 6L, 7L, 8L, 9L, 101L);

        rated(1);
        saved(LongStream.rangeClosed(101, 112).mapToObj(id -> usable(id, 1)).toArray(SavedSeedRow[]::new));
        assertThat(ids(seeds(4, 2).forSimilar()))
                .containsExactly(1L, 101L, 102L, 103L, 104L, 105L, 106L, 107L, 108L, 109L);

        rated();
        saved();
        assertThat(seeds(4, 2).forSimilar()).isEmpty();
        assertThat(seeds(4, 2).forKnown()).isEmpty();
    }

    @Test
    void 여러_곡을_담은_아티스트가_모자라면_나머지는_최근에_담은_순으로_채운다() {
        rated(LongStream.rangeClosed(1, 10).toArray());
        saved(usable(101, 1), usable(102, 1), usable(103, 1), usable(104, 1), usable(105, 2));

        assertThat(ids(seeds(4, 2).forSimilar()).subList(6, 10)).containsExactly(101L, 102L, 105L, 103L);
    }

    @Test
    void 여러_곡을_담은_수가_같으면_최근에_담은_아티스트가_먼저다() {
        rated(LongStream.rangeClosed(1, 10).toArray());
        saved(usable(101, 1), usable(102, 1), usable(103, 2), usable(104, 2), usable(105, 2));

        assertThat(ids(seeds(4, 2).forSimilar()).subList(6, 10)).containsExactly(101L, 102L, 103L, 104L);
    }

    @Test
    void 평가와_담기에_모두_있으면_평가_자리에_한_번만_들고_평가_자리에_못_들면_담기_자리_후보가_된다() {
        rated(LongStream.rangeClosed(1, 10).toArray());
        // 2는 평가 쪽 앞 6명 안, 8은 밖
        saved(usable(2, 3), usable(8, 1), usable(101, 1));

        List<Seed> seeds = seeds(4, 2).forSimilar();

        assertThat(ids(seeds)).containsExactly(1L, 2L, 3L, 4L, 5L, 6L, 7L, 9L, 8L, 101L);
        assertThat(seeds.get(1).kind()).isEqualTo(DigSeedKind.RATING);
        assertThat(seeds.get(8).kind()).isEqualTo(DigSeedKind.DIG_SAVE);
    }

    @Test
    void 담은_아티스트는_쓸_곡이_있는_용도에만_자리를_차지한다() {
        rated(LongStream.rangeClosed(1, 10).toArray());
        saved(new SavedSeedRow(101L, 1101L, "본인 곡만", 1, true, false),
                new SavedSeedRow(102L, 1102L, "비슷한 아티스트의 곡만", 1, false, true),
                new SavedSeedRow(103L, 1103L, "아직 모으지 않음", 4, false, false),
                usable(104, 1));

        SeedSet seeds = seeds(4, 2);

        assertThat(ids(seeds.forSimilar())).contains(102L, 104L).doesNotContain(101L, 103L).hasSize(10);
        assertThat(ids(seeds.forKnown())).contains(101L, 104L).doesNotContain(102L, 103L).hasSize(10);
        // 용도가 둘이어도 담은 쪽 조회는 한 번. 상위 몇 명까지 볼지는 카드 후보를 찾을 때와 같은 설정
        verify(repository, times(1)).findSavedSeeds(USER_ID, Set.of(), NOW.minusDays(90),
                NOW.minusDays(DigCandidateFinder.SKIP_DAYS), SIMILAR_LINK_LIMIT);
    }

    @Test
    void 전용_자리가_0이면_담기를_섞은_예전_시드를_두_용도에_그대로_쓴다() {
        List<SeedRow> previous = List.of(new SeedRow(1L, 1001L, "평가", "RATING", 9),
                new SeedRow(101L, 1101L, "담기", "DIG_SAVE", null),
                new SeedRow(2L, 1002L, "나중에 듣기", "LISTEN_LATER", null));
        when(repository.findSeeds(USER_ID, DigCandidateFinder.HIGH_RATING_HALF, true, 10)).thenReturn(previous);

        SeedSet seeds = seeds(0, 2);

        assertThat(ids(seeds.forSimilar())).containsExactly(1L, 101L, 2L);
        assertThat(seeds.forKnown()).isEqualTo(seeds.forSimilar());
        verify(repository, never()).findSavedSeeds(anyLong(), any(), any(), any(), anyInt());
    }

    @Test
    void 최근_자리가_0이면_여러_곡을_담은_아티스트부터이고_전용_자리보다_커도_전용_자리까지만_쓴다() {
        rated(LongStream.rangeClosed(1, 10).toArray());
        saved(usable(101, 1), usable(102, 1), usable(103, 2), usable(104, 3));

        assertThat(ids(seeds(2, 0).forSimilar())).containsExactly(1L, 2L, 3L, 4L, 5L, 6L, 7L, 8L, 104L, 103L);
        assertThat(ids(seeds(1, 2).forSimilar())).containsExactly(1L, 2L, 3L, 4L, 5L, 6L, 7L, 8L, 9L, 101L);
    }

    @ParameterizedTest
    @CsvSource({"0,30", "2,0"})
    void 넘긴_횟수나_쉬는_기간이_0이면_쉬는_아티스트를_찾지_않는다(int skipRestCount, int restDays) {
        DigCandidateFinder finder = new DigCandidateFinder(repository, mock(TasteProperties.class),
                new DigPreferenceProperties(4, 2, 90, 2, skipRestCount, 90, restDays, true),
                mock(DigSessionProperties.class));

        assertThat(finder.restingArtistIds(new DigContext(USER_ID, NOW))).isEmpty();
        verifyNoInteractions(repository);
    }

    @ParameterizedTest
    @CsvSource({"-1,2,90,2,2,90,30", "11,2,90,2,2,90,30", "4,-1,90,2,2,90,30", "4,2,0,2,2,90,30", "4,2,90,-1,2,90,30",
            "4,2,90,2,-1,90,30", "4,2,90,2,2,0,30", "4,2,90,2,2,90,-1"})
    void 범위를_벗어난_설정이면_시작하지_않는다(int savedSeeds, int savedRecentSeeds, int savedRepeatDays, int savedMinCards,
            int skipRestCount, int skipWindowDays, int restDays) {
        assertThatThrownBy(() -> new DigPreferenceProperties(savedSeeds, savedRecentSeeds, savedRepeatDays,
                savedMinCards, skipRestCount, skipWindowDays, restDays, true))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private SeedSet seeds(int savedSeeds, int savedRecentSeeds) {
        return new DigCandidateFinder(repository, mock(TasteProperties.class),
                new DigPreferenceProperties(savedSeeds, savedRecentSeeds, 90, 2, 2, 90, 30, true), properties)
                .seeds(new DigContext(USER_ID, NOW));
    }

    private void rated(long... artistIds) {
        when(repository.findSeeds(anyLong(), anyInt(), anyBoolean(), anyInt())).thenReturn(LongStream.of(artistIds)
                .mapToObj(id -> new SeedRow(id, 1000 + id, "평가 " + id, "RATING", 9)).toList());
    }

    private void saved(SavedSeedRow... rows) {
        when(repository.findSavedSeeds(anyLong(), any(), any(), any(), anyInt())).thenReturn(List.of(rows));
    }

    private static SavedSeedRow usable(long artistId, int recentSongs) {
        return new SavedSeedRow(artistId, 1000 + artistId, "담기 " + artistId, recentSongs, true, true);
    }

    private static List<Long> ids(List<Seed> seeds) {
        return seeds.stream().map(Seed::artistId).toList();
    }
}
