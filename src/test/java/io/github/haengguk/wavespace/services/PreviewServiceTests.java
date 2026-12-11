package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ItunesAlbumLookup;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.dto.PreviewTrackResponseDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.cache.CacheManager;

import java.util.List;
import java.util.Optional;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PreviewServiceTests {

    @Mock
    private MusicSearchService musicSearchService;
    @Mock
    private ItunesClient itunesClient;
    @Mock
    private SongService songService;
    @Mock
    private SongRepository songRepository;
    @Mock
    private CacheManager cacheManager;
    @InjectMocks
    private PreviewService previewService;

    @Test
    void 곡은_iTunes_조회_결과의_미리듣기를_그대로_돌려준다() {
        when(musicSearchService.lookupTrack(11L)).thenReturn(Optional.of(track(11L, 1L, "Radiohead", "https://p/11.m4a")));

        assertThat(previewService.songPreview(11L))
                .contains(new PreviewTrackResponseDto(11L, "곡 11", "Radiohead", "cover-11.jpg", "https://p/11.m4a"));
    }

    @Test
    void 곡에_미리듣기가_없으면_비어_있다() {
        when(musicSearchService.lookupTrack(11L)).thenReturn(Optional.of(track(11L, 1L, "Radiohead", null)));

        assertThat(previewService.songPreview(11L)).isEmpty();
    }

    @Test
    void 앨범은_뮤직비디오와_미리듣기_없는_곡을_건너뛰고_첫_곡을_고른다() {
        ItunesResultDto video = track(1L, 1L, "Radiohead", "https://p/1.m4v");
        video.setKind("music-video");
        ItunesResultDto silent = track(2L, 1L, "Radiohead", null);
        ItunesResultDto playable = track(3L, 1L, "Radiohead", "https://p/3.m4a");
        when(musicSearchService.lookupAlbum(50L))
                .thenReturn(Optional.of(new ItunesAlbumLookup(new ItunesResultDto(), List.of(video, silent, playable))));

        assertThat(previewService.albumPreview(50L)).map(PreviewTrackResponseDto::itunesTrackId).contains(3L);
    }

    @Test
    void 아티스트는_같은_ID의_인기_곡_1위를_먼저_쓴다() {
        when(songService.getTopTracksByArtist("Radiohead"))
                .thenReturn(List.of(song(20L, 999L, "Radiohead Tribute"), song(21L, 1L, "Radiohead")));
        when(musicSearchService.lookupTrack(21L)).thenReturn(Optional.of(track(21L, 1L, "Radiohead", "https://p/21.m4a")));

        assertThat(previewService.artistPreview("Radiohead", 1L)).map(PreviewTrackResponseDto::itunesTrackId).contains(21L);
        verify(itunesClient, never()).search("Radiohead", "artist");
    }

    @Test
    void 리뷰된_곡이_없으면_iTunes_아티스트_검색에서_같은_아티스트의_첫_곡을_쓴다() {
        when(songService.getTopTracksByArtist("Radiohead")).thenReturn(List.of());
        when(itunesClient.search("Radiohead", "artist")).thenReturn(List.of(
                track(30L, 999L, "Radiohead Tribute", "https://p/30.m4a"),
                track(31L, 1L, "Radiohead", "https://p/31.m4a")));

        assertThat(previewService.artistPreview("Radiohead", 1L)).map(PreviewTrackResponseDto::itunesTrackId).contains(31L);
        verify(musicSearchService, never()).lookupTrack(anyLong());
    }

    @Test
    void 아티스트_ID를_모르면_이름이_정확히_같은_곡만_쓴다() {
        when(songService.getTopTracksByArtist("radiohead")).thenReturn(List.of(song(20L, null, "Radiohead Tribute")));
        when(itunesClient.search("radiohead", "artist")).thenReturn(List.of(
                track(30L, 999L, "Radiohead Tribute", "https://p/30.m4a"),
                track(31L, 1L, "Radiohead", "https://p/31.m4a")));

        assertThat(previewService.artistPreview("radiohead", null)).map(PreviewTrackResponseDto::itunesTrackId).contains(31L);
    }

    @Test
    void 여러_곡은_한_번에_조회하고_미리듣기가_있는_저장된_곡만_요청한_순서로_돌려준다() {
        when(songRepository.findByItunesTrackIdIn(List.of(12L, 11L, 13L, 99L)))
                .thenReturn(List.of(entity(11L), entity(12L), entity(13L)));
        when(itunesClient.lookupMany(List.of(11L, 12L, 13L), null)).thenReturn(List.of(
                track(11L, 1L, "Radiohead", "https://p/11.m4a"),
                track(12L, 1L, "Radiohead", "https://p/12.m4a"),
                track(13L, 1L, "Radiohead", null)));

        assertThat(previewService.previewsOf(List.of(12L, 11L, 13L, 99L)))
                .extracting(PreviewTrackResponseDto::itunesTrackId).containsExactly(12L, 11L);
        verify(musicSearchService, never()).lookupTrack(anyLong());
    }

    @Test
    void 한_번에_50곡을_넘기면_조회하지_않고_거절한다() {
        List<Long> ids = LongStream.rangeClosed(1, 51).boxed().toList();

        assertThatThrownBy(() -> previewService.previewsOf(ids)).isInstanceOf(BusinessException.class);
        verifyNoInteractions(songRepository, itunesClient);
    }

    private static Song entity(Long itunesTrackId) {
        Song song = new Song();
        song.setItunesTrackId(itunesTrackId);
        return song;
    }

    private static ItunesResultDto track(Long trackId, Long artistId, String artistName, String previewUrl) {
        ItunesResultDto track = new ItunesResultDto();
        track.setKind("song");
        track.setTrackId(trackId);
        track.setArtistId(artistId);
        track.setArtistName(artistName);
        track.setTrackName("곡 " + trackId);
        track.setArtworkUrl100("cover-" + trackId + ".jpg");
        track.setPreviewUrl(previewUrl);
        return track;
    }

    private static SongResponseDto song(Long itunesTrackId, Long itunesArtistId, String artist) {
        SongResponseDto song = new SongResponseDto();
        song.setItunesTrackId(itunesTrackId);
        song.setItunesArtistId(itunesArtistId);
        song.setArtist(artist);
        return song;
    }
}
