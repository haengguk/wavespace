package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MusicSearchServiceTests {

    @Mock
    private ItunesClient itunesClient;
    @Mock
    private SongRepository songRepository;
    @Mock
    private AlbumRepository albumRepository;
    @InjectMocks
    private MusicSearchService musicSearchService;

    @Test
    void 내부_통계는_캐시된_검색_결과를_바꾸지_않고_복사본에만_채운다() {
        ItunesResultDto cached = result(11L, "2020-01-01");
        Song stored = new Song();
        stored.setItunesTrackId(11L);
        stored.applyReviewStats(3, 4.5);
        when(itunesClient.search("oasis", "song")).thenReturn(List.of(cached));
        when(songRepository.findByItunesTrackIdIn(List.of(11L))).thenReturn(List.of(stored));

        List<ItunesResultDto> results = musicSearchService.searchMusic("oasis", "song");

        assertThat(results.get(0).getReviewCount()).isEqualTo(3);
        assertThat(results.get(0).getAverageRating()).isEqualTo(4.5);
        assertThat(cached.getReviewCount()).isZero();
        assertThat(cached.getAverageRating()).isZero();
    }

    @Test
    void 앨범_검색은_저장된_앨범의_통계를_복사본에만_채운다() {
        ItunesResultDto cached = new ItunesResultDto();
        cached.setCollectionId(50L);
        Album stored = new Album();
        stored.setItunesCollectionId(50L);
        stored.applyReviewStats(2, 3.5);
        when(itunesClient.searchAlbums("kid a")).thenReturn(List.of(cached));
        when(albumRepository.findByItunesCollectionIdIn(List.of(50L))).thenReturn(List.of(stored));

        List<ItunesResultDto> results = musicSearchService.searchMusic("kid a", "album");

        assertThat(results.get(0).getReviewCount()).isEqualTo(2);
        assertThat(results.get(0).getAverageRating()).isEqualTo(3.5);
        assertThat(cached.getReviewCount()).isZero();
    }

    @Test
    void 앨범은_발매일_최신순으로_정렬하고_캐시된_목록은_바꾸지_않는다() {
        ItunesResultDto old = result(1L, "2001-01-01");
        ItunesResultDto recent = result(2L, "2022-01-01");
        ItunesResultDto unknown = result(3L, null);
        List<ItunesResultDto> cached = List.of(old, recent, unknown);
        when(itunesClient.searchAlbums("oasis")).thenReturn(cached);

        List<ItunesResultDto> albums = musicSearchService.getArtistAlbums("oasis");

        assertThat(albums).extracting(ItunesResultDto::getTrackId).containsExactly(2L, 1L, 3L);
        assertThat(cached).containsExactly(old, recent, unknown);
    }

    @Test
    void 곡_조회는_뮤직비디오를_곡으로_돌려주지_않는다() {
        ItunesResultDto video = result(7L, "2017-05-02");
        video.setKind("music-video");
        ItunesResultDto song = result(8L, "2017-04-27");
        song.setKind("song");
        when(itunesClient.lookup(7L)).thenReturn(Optional.of(video));
        when(itunesClient.lookup(8L)).thenReturn(Optional.of(song));

        assertThat(musicSearchService.lookupTrack(7L)).isEmpty();
        assertThat(musicSearchService.lookupTrack(8L)).contains(song);
    }

    @Test
    void 곡_검색은_같은_곡의_다른_수록판을_하나로_묶는다() {
        ItunesResultDto album = result(1L, "2017-04-27");
        album.setTrackName("Thunder");
        album.setArtistName("Imagine Dragons");
        album.setCollectionName("Evolve");
        ItunesResultDto compilation = result(2L, "2017-04-27");
        compilation.setTrackName("Thunder");
        compilation.setArtistName("Imagine Dragons");
        compilation.setCollectionName("2018 Award Nominees");
        compilation.setCollectionArtistName("Various Artists");
        when(itunesClient.search("thunder", "song")).thenReturn(List.of(compilation, album));
        when(songRepository.findByItunesTrackIdIn(List.of(2L, 1L))).thenReturn(List.of());

        assertThat(musicSearchService.searchMusic("thunder", "song"))
                .extracting(ItunesResultDto::getTrackId).containsExactly(1L);
    }

    @Test
    void 빈_검색어는_외부_호출_없이_빈_목록을_돌려준다() {
        assertThat(musicSearchService.searchMusic("  ", "song")).isEmpty();
        assertThat(musicSearchService.getArtistAlbums(null)).isEmpty();
    }

    private ItunesResultDto result(Long trackId, String releaseDate) {
        ItunesResultDto result = new ItunesResultDto();
        result.setTrackId(trackId);
        result.setReleaseDate(releaseDate);
        return result;
    }
}
