package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.dto.DigReasonDto.ArtistRef;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Candidate;
import io.github.haengguk.wavespace.services.DigCandidateFinder.SeedSet;
import io.github.haengguk.wavespace.services.DigSessionService.Pick;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 몫 채우기. 미리듣기 확인 없이 고른 곡을 그대로 돌려주는 주간 디깅 고르기로 확인. 곡 번호가 곧 아티스트 번호
class DigSessionServiceTests {

    private static final long USER_ID = 1L;
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-14T00:00:00Z"), ClockConfig.SERVICE_ZONE);
    private static final LocalDate WEEK = LocalDate.of(2026, 12, 14);

    private final DigCandidateFinder finder = mock(DigCandidateFinder.class);

    // 비슷한 아티스트는 평가 쪽 10장 뒤에 담기 쪽 3장. 다른 출처는 자기 몫을 채울 만큼 넉넉함
    @BeforeEach
    void setUp() {
        when(finder.seeds(any())).thenReturn(new SeedSet(List.of(), List.of()));
        when(finder.judgedKeys(any())).thenReturn(Set.of());
        when(finder.restingArtistIds(any())).thenReturn(Set.of());
        List<Candidate> similar = new ArrayList<>(seeded(100, 10, DigSeedKind.RATING));
        similar.addAll(seeded(200, 3, DigSeedKind.DIG_SAVE));
        when(finder.similarArtists(any(), anyList(), anyDouble())).thenReturn(similar);
        when(finder.recentFriendRatings(any(), anyInt())).thenReturn(plain(DigSource.FRIEND_RATING, 300, 10));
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
        verify(finder, times(1)).similarArtists(any(), anyList(), anyDouble());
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
        // 나올 수 있는 곡은 친구 평가 10곡뿐이고 그중 둘은 쉬는 아티스트. 300번은 비슷한 아티스트로도 나옴
        when(finder.similarArtists(any(), anyList(), anyDouble()))
                .thenReturn(seeded(300, 1, DigSeedKind.DIG_SAVE));
        when(finder.knownArtists(any(), anyList(), anyDouble())).thenReturn(List.of());
        when(finder.listNeighbors(any())).thenReturn(List.of());
        when(finder.tasteNeighbors(any())).thenReturn(List.of());
        when(finder.restrict(any(), any(), any())).thenReturn(List.of());
        when(finder.restingArtistIds(any())).thenReturn(Set.of(300L, 301L));

        assertThat(songs(pickWeekly(preferences(4, 2), 15)))
                .containsExactlyInAnyOrderElementsOf(LongStream.range(300, 310).boxed().toList());
        // 다른 곡으로 자리가 차면 쉬는 아티스트는 쓰이지 않음
        assertThat(songs(pickWeekly(preferences(4, 2), 8))).doesNotContain(300L, 301L).hasSize(8);
        assertThat(songs(pickWeekly(preferences(4, 2), 9))).contains(300L).doesNotContain(301L).hasSize(9);
    }

    private List<Pick> pickWeekly(DigPreferenceProperties preferences) {
        return pickWeekly(preferences, 15);
    }

    private List<Pick> pickWeekly(DigPreferenceProperties preferences, int size) {
        return new DigSessionService(finder, mock(SongRepository.class), mock(ArtistRepository.class),
                mock(PreviewService.class), mock(ArtistDigTrackOnDemandService.class),
                mock(ArtistSimilarSyncService.class), mock(DigSessionProperties.class), preferences, CLOCK)
                .pickWeekly(USER_ID, WEEK, Set.of(), size);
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
        return new SongRef(id, "곡 " + id, "가수 " + id, id);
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
