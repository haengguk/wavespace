package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class ArtistSongsApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @MockitoBean
    private ItunesClient itunesClient;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private SongRepository songRepository;

    @BeforeEach
    void setUp() {
        reset(itunesClient);
    }

    @Test
    void 비로그인도_대표곡_순서의_곡과_저장된_평점을_함께_조회한다() throws Exception {
        long artistId = SEQUENCE.incrementAndGet();
        long ratedTrackId = SEQUENCE.incrementAndGet();
        long newTrackId = SEQUENCE.incrementAndGet();
        Song rated = saveSong(artistId, ratedTrackId);
        when(itunesClient.lookupArtistSongs(artistId, null)).thenReturn(List.of(
                artist(artistId), track(artistId, newTrackId, "첫 대표곡"), track(artistId, ratedTrackId, "평가된 곡")));

        mockMvc.perform(get("/api/artists/{id}/songs", artistId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.artistName").value("통합 가수"))
                .andExpect(jsonPath("$.partial").value(false))
                .andExpect(jsonPath("$.songs.length()").value(2))
                .andExpect(jsonPath("$.songs[0].itunesTrackId").value(newTrackId))
                .andExpect(jsonPath("$.songs[0].id").isEmpty())
                .andExpect(jsonPath("$.songs[1].id").value(rated.getId()))
                .andExpect(jsonPath("$.songs[1].averageRating").value(4.5));
    }

    @Test
    void 어디에도_없는_아티스트는_404() throws Exception {
        mockMvc.perform(get("/api/artists/{id}/songs", SEQUENCE.incrementAndGet()))
                .andExpect(status().isNotFound());
    }

    @Test
    void 숫자가_아닌_주소는_곡_목록으로_보지_않는다() throws Exception {
        mockMvc.perform(get("/api/artists/{name}/songs", "radiohead"))
                .andExpect(status().isNotFound());
    }

    private Song saveSong(long artistId, long trackId) {
        Song song = new Song();
        song.setItunesTrackId(trackId);
        song.setItunesArtistId(artistId);
        song.setTitle("평가된 곡");
        song.setArtist("통합 가수");
        song.applyReviewStats(2, 4.5);
        return songRepository.save(song);
    }

    private static ItunesResultDto artist(long artistId) {
        ItunesResultDto result = new ItunesResultDto();
        result.setWrapperType("artist");
        result.setArtistId(artistId);
        result.setArtistName("통합 가수");
        return result;
    }

    private static ItunesResultDto track(long artistId, long trackId, String title) {
        ItunesResultDto result = new ItunesResultDto();
        result.setWrapperType("track");
        result.setKind("song");
        result.setArtistId(artistId);
        result.setArtistName("통합 가수");
        result.setTrackId(trackId);
        result.setTrackName(title);
        return result;
    }
}
