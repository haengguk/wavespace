package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.repositories.SongRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SongStoreUrlTests {

    private static final String STORE_URL = "https://music.apple.com/kr/album/song/1?i=11";

    @Mock
    private SongRepository songRepository;
    @Mock
    private MusicSearchService musicSearchService;
    @Mock
    private SongVersionService songVersionService;
    @InjectMocks
    private SongService songService;

    @Test
    void 저장_전_곡은_iTunes_조회_결과의_스토어_링크를_응답에_담는다() {
        ItunesResultDto result = new ItunesResultDto();
        result.setTrackId(11L);
        result.setTrackName("Song");
        result.setTrackViewUrl(STORE_URL);
        when(songRepository.findByItunesTrackId(11L)).thenReturn(Optional.empty());
        when(musicSearchService.lookupTrack(11L)).thenReturn(Optional.of(result));
        when(songVersionService.findSavedVersion(any())).thenReturn(Optional.empty());

        SongResponseDto response = songService.getSongResponseByItunesId(11L).orElseThrow();

        assertThat(response.getId()).isNull();
        assertThat(response.getStoreUrl()).isEqualTo(STORE_URL);
    }
}
