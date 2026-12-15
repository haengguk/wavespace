package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.DigTrackRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.LinkRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Candidate;
import io.github.haengguk.wavespace.services.DigCandidateFinder.DigContext;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Seed;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 후보 목록의 순서와 근거. 아티스트마다 대표곡 하나이고 곡 번호는 아티스트 번호와 같음
class DigCandidateFinderTests {

    private static final long USER_ID = 1L;
    private static final DigContext CONTEXT = new DigContext(USER_ID, LocalDateTime.of(2026, 12, 16, 21, 0));
    private static final Seed RATED = new Seed(1L, 1L, "평가한 가수", DigSeedKind.RATING, new BigDecimal("4.5"));
    private static final Seed SAVED = new Seed(2L, 2L, "담은 가수", DigSeedKind.DIG_SAVE, null);

    private final DigCandidateRepository repository = mock(DigCandidateRepository.class);

    @BeforeEach
    void setUp() {
        when(repository.findDigTracks(anyCollection(), anyLong(), any())).thenAnswer(invocation -> {
            Collection<Long> artists = invocation.getArgument(0);
            return artists.stream().sorted().map(id -> new DigTrackRow(id, 1, song(id))).toList();
        });
    }

    @Test
    void 비슷한_아티스트는_열_번째까지가_모두_앞에_오고_그_뒤가_이어진다() {
        when(repository.findLinks(anyCollection(), anyInt())).thenReturn(Stream.concat(
                links(RATED, 100, 1, 30), links(SAVED, 200, 1, 30)).toList());

        List<Long> artists = artists(finder(30).similarArtists(CONTEXT, List.of(RATED, SAVED), 0.5));

        assertThat(artists).hasSize(60);
        // 두 시드의 가까운 10명씩을 함께 섞고, 시드별로 나누지 않음
        assertThat(artists.subList(0, 20)).allMatch(id -> id % 100 <= 10)
                .anyMatch(id -> id < 200).anyMatch(id -> id > 200);
        assertThat(artists.subList(20, 60)).allMatch(id -> id % 100 > 10);
        assertThat(artists.subList(0, 20)).isNotEqualTo(artists.subList(0, 20).stream().sorted().toList());
    }

    @Test
    void 두_시드와_이어진_아티스트는_가까운_순위로_이어진_시드를_근거로_하고_앞쪽에_둔다() {
        LinkRow farFromRated = new LinkRow(RATED.artistId(), 300L, 300L, "FOUND", 15);
        LinkRow nearToSaved = new LinkRow(SAVED.artistId(), 300L, 300L, "FOUND", 3);
        when(repository.findLinks(anyCollection(), anyInt())).thenReturn(Stream.concat(
                links(RATED, 100, 11, 5), Stream.of(farFromRated, nearToSaved)).toList());

        List<Candidate> candidates = finder(30).similarArtists(CONTEXT, List.of(RATED, SAVED), 0.5);

        assertThat(artists(candidates)).hasSize(6).startsWith(300L);
        assertThat(candidates.get(0).reason().seedArtist().name()).isEqualTo("담은 가수");
        assertThat(candidates.get(0).reason().seedKind()).isEqualTo(DigSeedKind.DIG_SAVE);
    }

    @Test
    void 몇_번째까지_읽을지는_설정을_따른다() {
        finder(12).similarArtists(CONTEXT, List.of(RATED), 0.5);

        verify(repository).findLinks(anyCollection(), eq(12));
    }

    private DigCandidateFinder finder(int similarLinkLimit) {
        return new DigCandidateFinder(repository, mock(TasteProperties.class),
                new DigPreferenceProperties(4, 2, 90, 2, 2, 90, 30, true),
                new DigSessionProperties(0.5, 0.2, 0.4, 0.7, List.of(), List.of(), similarLinkLimit));
    }

    // 시드와 rank번째부터 이어진 아티스트 count명. 번호는 base + 순위
    private static Stream<LinkRow> links(Seed seed, long base, int rank, int count) {
        return IntStream.range(rank, rank + count)
                .mapToObj(nth -> new LinkRow(seed.artistId(), base + nth, base + nth, "FOUND", nth));
    }

    private static SongRef song(long id) {
        return new SongRef(id, "곡 " + id, "가수 " + id, id);
    }

    private static List<Long> artists(List<Candidate> candidates) {
        return candidates.stream().map(candidate -> candidate.songs().get(0).itunesArtistId()).toList();
    }
}
