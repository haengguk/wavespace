package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ArtistSongResponseDto;
import io.github.haengguk.wavespace.dto.ArtistSongsResponseDto;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ArtistSongServiceTests {

    private static final long ARTIST_ID = 657515L;

    @Mock
    private ItunesClient itunesClient;
    @Mock
    private SongRepository songRepository;
    @Mock
    private ArtistRepository artistRepository;
    @InjectMocks
    private ArtistSongService artistSongService;

    @BeforeEach
    void setUp() {
        when(artistRepository.findByItunesArtistId(ARTIST_ID)).thenReturn(Optional.empty());
        when(songRepository.findByItunesTrackIdIn(anyList())).thenReturn(List.of());
        stored();
    }

    @Test
    void iTunes_대표곡_순서를_지키고_저장된_평점만_채운다() {
        ItunesResultDto creep = track(1L, "Creep", "Radiohead", ARTIST_ID);
        ItunesResultDto airbag = track(2L, "Airbag", "Radiohead", ARTIST_ID);
        lookup(artist("Radiohead"), creep, airbag);
        when(songRepository.findByItunesTrackIdIn(List.of(1L, 2L))).thenReturn(List.of(song(20L, 2L, "Airbag", 3, 4.5)));

        ArtistSongsResponseDto response = artistSongService.getSongs(ARTIST_ID);

        assertThat(response.artistName()).isEqualTo("Radiohead");
        assertThat(response.partial()).isFalse();
        assertThat(response.songs()).extracting(ArtistSongResponseDto::itunesTrackId).containsExactly(1L, 2L);
        assertThat(response.songs().get(0).id()).isNull();
        assertThat(response.songs().get(0).previewUrl()).isEqualTo("https://preview/1");
        assertThat(response.songs().get(0).releaseYear()).isEqualTo(1997);
        assertThat(response.songs().get(1).id()).isEqualTo(20L);
        assertThat(response.songs().get(1).averageRating()).isEqualTo(4.5);
        assertThat(response.songs().get(1).reviewCount()).isEqualTo(3);
        // 캐시된 조회 결과는 그대로
        assertThat(airbag.getReviewCount()).isZero();
    }

    @Test
    void 인기_곡은_앞의_100곡까지고_곡_찾기는_받은_곡을_모두_준다() {
        ItunesResultDto[] results = IntStream.rangeClosed(0, 130)
                .mapToObj(number -> number == 0 ? artist("Radiohead")
                        : track((long) number, "Song " + number, "Radiohead", ARTIST_ID))
                .toArray(ItunesResultDto[]::new);
        lookup(results);

        assertThat(artistSongService.getSongs(ARTIST_ID).songs()).hasSize(100);
        assertThat(artistSongService.getAllSongs(ARTIST_ID)).hasSize(130)
                .last().extracting(ArtistSongResponseDto::title).isEqualTo("Song 130");
    }

    @Test
    void 제목에만_이름이_있는_남의_곡은_빼고_공동_명의_곡은_남긴다() {
        lookup(artist("Joan"),
                track(1L, "Gata Fiera (feat. Joan)", "Trebol Clan", 9L),
                track(2L, "Distancia", "Joan & Jonep", 10L),
                track(3L, "so good", "Joan", ARTIST_ID));

        assertThat(artistSongService.getSongs(ARTIST_ID).songs())
                .extracting(ArtistSongResponseDto::itunesTrackId).containsExactly(2L, 3L);
    }

    @Test
    void 음반만_다른_같은_곡은_한_번만_나온다() {
        ItunesResultDto single = track(1L, "Burn the Witch", "Radiohead", ARTIST_ID);
        single.setCollectionName("Burn the Witch - Single");
        ItunesResultDto album = track(2L, "Burn the Witch", "Radiohead", ARTIST_ID);
        lookup(artist("Radiohead"), single, album);

        assertThat(artistSongService.getSongs(ARTIST_ID).songs())
                .extracting(ArtistSongResponseDto::itunesTrackId).containsExactly(2L);
    }

    @Test
    void 목록에_없는_평가된_곡은_평점순으로_뒤에_붙이고_평가가_없는_저장된_곡은_붙이지_않는다() {
        lookup(artist("Radiohead"), track(1L, "Creep", "Radiohead", ARTIST_ID));
        stored(song(30L, 3L, "Rare B-side", 1, 3.0), song(40L, 4L, "Live Cut", 2, 5.0), song(50L, 5L, "Unrated", 0, 0));

        assertThat(artistSongService.getSongs(ARTIST_ID).songs())
                .extracting(ArtistSongResponseDto::itunesTrackId).containsExactly(1L, 4L, 3L);
    }

    @Test
    void 같은_곡의_다른_판에_평가가_있으면_자리는_그대로_두고_그_판으로_바꾼다() {
        lookup(artist("Radiohead"), track(1L, "Creep", "Radiohead", ARTIST_ID), track(2L, "Airbag", "Radiohead", ARTIST_ID));
        stored(song(90L, 9L, "Creep", 4, 4.0));

        assertThat(artistSongService.getSongs(ARTIST_ID).songs())
                .extracting(ArtistSongResponseDto::itunesTrackId).containsExactly(9L, 2L);
    }

    @Test
    void 기본_스토어에_곡이_없으면_KR_스토어로_보완한다() {
        when(itunesClient.lookupArtistSongs(ARTIST_ID, null)).thenReturn(List.of(artist("새 가수")));
        when(itunesClient.lookupArtistSongs(ARTIST_ID, "KR"))
                .thenReturn(List.of(artist("새 가수"), track(7L, "첫 곡", "새 가수", ARTIST_ID)));

        ArtistSongsResponseDto response = artistSongService.getSongs(ARTIST_ID);

        assertThat(response.songs()).extracting(ArtistSongResponseDto::itunesTrackId).containsExactly(7L);
    }

    @Test
    void 기본_스토어에_곡이_있으면_KR_스토어를_부르지_않는다() {
        lookup(artist("Radiohead"), track(1L, "Creep", "Radiohead", ARTIST_ID));

        artistSongService.getSongs(ARTIST_ID);

        verify(itunesClient, never()).lookupArtistSongs(any(), eq("KR"));
    }

    @Test
    void iTunes가_실패하면_저장된_곡만_돌려주고_일부임을_알린다() {
        when(itunesClient.lookupArtistSongs(ARTIST_ID, null)).thenThrow(unavailable());
        stored(song(30L, 3L, "Creep", 0, 0));

        ArtistSongsResponseDto response = artistSongService.getSongs(ARTIST_ID);

        assertThat(response.partial()).isTrue();
        assertThat(response.artistName()).isEqualTo("Radiohead");
        assertThat(response.songs()).extracting(ArtistSongResponseDto::id).containsExactly(30L);
    }

    @Test
    void iTunes가_실패하고_저장된_곡도_없으면_그_오류를_전달한다() {
        when(itunesClient.lookupArtistSongs(ARTIST_ID, null)).thenThrow(unavailable());

        assertThatThrownBy(() -> artistSongService.getSongs(ARTIST_ID))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.EXTERNAL_API_UNAVAILABLE);
    }

    @Test
    void 어디에도_없는_아티스트는_없음으로_알린다() {
        when(itunesClient.lookupArtistSongs(any(), any())).thenReturn(List.of());

        assertThatThrownBy(() -> artistSongService.getSongs(ARTIST_ID))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.NOT_FOUND);
    }

    private void lookup(ItunesResultDto... results) {
        when(itunesClient.lookupArtistSongs(ARTIST_ID, null)).thenReturn(List.of(results));
    }

    private void stored(Song... songs) {
        when(songRepository.findByItunesArtistIdInAndCatalogStatus(List.of(ARTIST_ID), CatalogStatus.ACTIVE))
                .thenReturn(List.of(songs));
    }

    private static BusinessException unavailable() {
        return new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, "외부 음악 서비스 응답 없음");
    }

    private static ItunesResultDto artist(String name) {
        ItunesResultDto result = new ItunesResultDto();
        result.setWrapperType("artist");
        result.setArtistId(ARTIST_ID);
        result.setArtistName(name);
        return result;
    }

    private static ItunesResultDto track(Long trackId, String title, String artistName, Long artistId) {
        ItunesResultDto result = new ItunesResultDto();
        result.setWrapperType("track");
        result.setKind("song");
        result.setTrackId(trackId);
        result.setTrackName(title);
        result.setArtistName(artistName);
        result.setArtistId(artistId);
        result.setCollectionName("OK Computer");
        result.setReleaseDate("1997-05-28T07:00:00Z");
        result.setPreviewUrl("https://preview/" + trackId);
        return result;
    }

    private static Song song(Long id, Long trackId, String title, long reviewCount, double averageRating) {
        Song song = new Song();
        song.setId(id);
        song.setItunesTrackId(trackId);
        song.setTitle(title);
        song.setArtist("Radiohead");
        song.applyReviewStats(reviewCount, averageRating);
        return song;
    }
}
