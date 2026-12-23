package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.DigPreferenceProperties;
import io.github.haengguk.wavespace.config.DigSessionProperties;
import io.github.haengguk.wavespace.config.TasteProperties;
import io.github.haengguk.wavespace.dto.DigCardDto;
import io.github.haengguk.wavespace.dto.DigSessionResponseDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.DigFamiliarity;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.ChartRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.DigTrackRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.DomesticMateRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.FriendRatingRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.LinkRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SavedSeedRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SeedRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.PreviewService.SongPreviews;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarSyncService;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.LongStream;
import java.util.stream.StreamSupport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

// 곡 풀 확장 설정을 모두 껐을 때의 구성. 기대값은 확장 전 코드(1b6a12ea)를 같은 후보로 돌려 얻은 카드 순서.
// 켜면 쓰일 후보(11번째 뒤의 비슷한 아티스트, 국내 아티스트, 하위 장르)도 함께 두어 끈 상태에서 끼어들지 않는지 확인.
// 곡 번호는 아티스트 번호 × 10 + 대표곡 순위
class DigExpansionOffTests {

    private static final long USER_ID = 1L;
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-16T00:00:00Z"), ClockConfig.SERVICE_ZONE);

    private final DigCandidateRepository repository = mock(DigCandidateRepository.class);
    private final SongRepository songRepository = mock(SongRepository.class);
    private final PreviewService previewService = mock(PreviewService.class);

    @BeforeEach
    void setUp() {
        when(repository.findSeeds(anyLong(), anyInt(), anyBoolean(), anyInt())).thenReturn(LongStream.rangeClosed(1, 8)
                .mapToObj(id -> new SeedRow(id, id, "평가 " + id, "RATING", 9)).toList());
        when(repository.findSavedSeeds(anyLong(), any(), any(), any(), anyInt())).thenReturn(LongStream.rangeClosed(11, 16)
                .mapToObj(id -> new SavedSeedRow(id, id, "담기 " + id, 1, true, id != 12)).toList());
        when(repository.findLinks(anyCollection(), anyInt())).thenAnswer(invocation -> {
            Collection<Long> seeds = invocation.getArgument(0);
            int perSeed = invocation.getArgument(1);
            return seeds.stream().sorted()
                    .flatMap(seed -> IntStream.rangeClosed(1, Math.min(perSeed, 30))
                            .mapToObj(rank -> new LinkRow(seed, seed * 100 + rank, seed * 100 + rank, "FOUND", rank,
                                    false)))
                    .toList();
        });
        when(repository.findDigTracks(anyCollection(), anyLong(), any())).thenAnswer(invocation -> {
            Collection<Long> artists = invocation.getArgument(0);
            return artists.stream().sorted()
                    .flatMap(artist -> IntStream.rangeClosed(1, 4)
                            .mapToObj(position -> new DigTrackRow(artist, position, song(artist, position))))
                    .toList();
        });
        // 친구 평가의 장르 조건에 걸리는 곡이 없도록 곡에 쓰는 두 장르를 모두 선호 장르로
        when(repository.findPreferredGenres(anyLong())).thenReturn(List.of("POP", "ROCK"));
        when(repository.findGenreTopSongs(anyLong(), anyCollection(), any(), anyInt())).thenReturn(
                LongStream.rangeClosed(5001, 5030).mapToObj(id -> new ChartRow(song(id, 1), "ROCK")).toList());
        when(repository.findGenreSongs(anyLong(), any(), any(), any(), anyInt())).thenReturn(
                LongStream.rangeClosed(6001, 6030).mapToObj(id -> new ChartRow(song(id, 1), "Rock")).toList());
        when(repository.findChartSongs(anyLong(), anyCollection(), any(), anyInt())).thenReturn(
                LongStream.rangeClosed(7001, 7030).mapToObj(id -> new ChartRow(song(id, 1), "Rock")).toList());
        when(repository.findFriendRatings(anyLong(), anyInt(), any(), any(), anyInt())).thenReturn(
                LongStream.rangeClosed(8001, 8010)
                        .mapToObj(id -> new FriendRatingRow(song(id, 1), 9L, "친구", 9)).toList());
        // 시드는 모두 국내, 이어진 아티스트(세 자리 이상 번호)는 모두 해외
        when(repository.findDomesticItunesArtistIds(anyCollection(), anyCollection()))
                .thenAnswer(invocation -> invocation.<Collection<Long>>getArgument(0).stream()
                        .filter(id -> id < 100).collect(Collectors.toSet()));
        when(repository.findDomesticLabelMates(anyLong(), anyCollection(), anyCollection(), anyCollection(),
                anyCollection(), any(), anyString(), anyInt())).thenAnswer(invocation -> {
            Collection<Long> seeds = invocation.getArgument(1);
            return seeds.stream().map(seed -> new DomesticMateRow(seed, 9000 + seed, "레이블", "LABEL")).toList();
        });
        when(repository.findSubgenres(anyCollection())).thenAnswer(invocation -> invocation
                .<Collection<Long>>getArgument(0).stream()
                .collect(Collectors.toMap(id -> id, id -> List.of(AppleSubgenre.INDIE_ROCK.getId()))));
        when(repository.findSubgenreArtists(anyLong(), anyCollection(), anyCollection(), any(), anyString(), anyInt()))
                .thenReturn(Map.of(AppleSubgenre.INDIE_ROCK.getId(), List.of(9501L, 9502L, 9503L)));
        when(songRepository.findAllById(any())).thenAnswer(invocation -> {
            Iterable<Long> ids = invocation.getArgument(0);
            return StreamSupport.stream(ids.spliterator(), false).map(id -> {
                Song song = new Song();
                song.setId(id);
                song.setItunesTrackId(id);
                return song;
            }).toList();
        });
        when(previewService.songPreviews(anyList())).thenAnswer(invocation -> {
            List<Song> songs = invocation.getArgument(0);
            return new SongPreviews(songs.stream().collect(Collectors.toMap(Song::getItunesTrackId,
                    song -> new PreviewTrackResponseDto(song.getItunesTrackId(), null, null, null, "p"))), false);
        });
    }

    @Test
    void 내_취향은_확장_전과_같은_카드를_같은_순서로_낸다() {
        assertThat(tracks(service().getTasteSession(USER_ID, 12)))
                .containsExactly(50121L, 122L, 15042L, 1042L, 80011L, 132L, 80091L, 50031L, 2031L, 11061L, 2072L, 6041L);
    }

    @Test
    void 직접_고르기는_친숙도와_장르에_관계없이_확장_전과_같은_카드를_낸다() {
        assertThat(tracks(service().getPickSession(USER_ID, null, DigFamiliarity.NEW, 12)))
                .containsExactly(50161L, 50251L, 15042L, 50031L, 50121L, 80091L, 1042L, 80011L, 2031L, 11061L, 2072L,
                        6041L);
        assertThat(tracks(service().getPickSession(USER_ID, PreferredGenre.ROCK, DigFamiliarity.NEW, 12)))
                .containsExactly(50161L, 50251L, 15041L, 50031L, 50121L, 80011L, 1042L, 80051L, 2032L, 11062L, 2072L,
                        6041L);
        assertThat(tracks(service().getPickSession(USER_ID, null, DigFamiliarity.FAMILIAR, 12)))
                .containsExactly(70091L, 80091L, 132L, 70231L, 70291L, 80011L, 21L, 50121L, 31L, 122L, 50031L, 51L);
    }

    // 친구 평가를 4장까지로 제한한 뒤의 순서. 확장 전에는 1041 자리에 다섯 번째 친구 평가
    @Test
    void 주간_디깅은_확장_전과_같은_곡을_같은_순서로_고른다() {
        assertThat(service().pickWeekly(USER_ID, LocalDate.of(2026, 12, 14), Set.of(), 15))
                .extracting(pick -> pick.song().songId())
                .containsExactly(80021L, 50181L, 80031L, 42L, 14022L, 80041L, 1072L, 50081L, 6091L, 50271L, 111L,
                        80011L, 1041L, 3101L, 11032L);
    }

    @Test
    void 같은_후보라도_설정을_켜면_국내_몫과_하위_장르_카드가_들어간다() {
        assertThat(service(30, 2, true).getTasteSession(USER_ID, 12).cards())
                .extracting(DigCardDto::source).contains(DigSource.LABEL_MATE, DigSource.SUBGENRE_ARTIST);
    }

    private DigSessionService service() {
        return service(10, 0, false);
    }

    private DigSessionService service(int similarLinkLimit, int domesticCards, boolean subgenreEnabled) {
        DigPreferenceProperties preferences = new DigPreferenceProperties(4, 2, 90, 2, 2, 90, 30, true);
        TasteProperties taste = mock(TasteProperties.class);
        when(taste.digMinRating()).thenReturn(new BigDecimal("4.5"));
        DigSessionProperties properties = new DigSessionProperties(0.5, 0.2, 0.4, 0.7, List.of(), List.of(),
                similarLinkLimit, domesticCards, subgenreEnabled);
        DigCandidateFinder finder = new DigCandidateFinder(repository, taste, preferences, properties);
        return new DigSessionService(finder, songRepository, mock(ArtistRepository.class),
                previewService, mock(ArtistDigTrackOnDemandService.class), mock(ArtistSimilarSyncService.class),
                mock(ItunesArtistResolver.class), properties, preferences, CLOCK);
    }

    private static List<Long> tracks(DigSessionResponseDto session) {
        return session.cards().stream().map(card -> card.song().itunesTrackId()).toList();
    }

    private static SongRef song(long artist, int position) {
        long id = artist * 10 + position;
        return new SongRef(id, "곡 " + artist + " " + position, "가수 " + artist, artist, id % 3 == 0 ? "Pop" : "Rock");
    }
}
