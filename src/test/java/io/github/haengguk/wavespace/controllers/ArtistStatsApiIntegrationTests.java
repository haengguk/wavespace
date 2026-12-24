package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.SongVersionFixture;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import java.util.concurrent.atomic.AtomicLong;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class ArtistStatsApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void 비로그인도_리뷰가_있는_곡만_모아_총_평가와_가중_평균과_곡_수를_받는다() throws Exception {
        String artist = "통계 가수 " + SEQUENCE.incrementAndGet();
        saveSong(artist, 3, 4.0);
        saveSong(artist, 1, 2.0);
        saveSong(artist, 0, 0.0);

        mockMvc.perform(get("/api/artists/{name}/stats", artist))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reviewCount").value(4))
                .andExpect(jsonPath("$.averageRating").value(3.5))
                .andExpect(jsonPath("$.trackCount").value(2));
    }

    @Test
    void 같은_곡의_다른_판은_평가_수를_한_번만_더한다() throws Exception {
        String artist = "통계 가수 " + SEQUENCE.incrementAndGet();
        Song first = saveSong(artist, 0, 0.0);
        Song second = saveSong(artist, 0, 0.0);
        saveSong(artist, 1, 2.0);
        SongVersionFixture.group(jdbc, first, second);
        jdbc.update("UPDATE songs SET review_count = 3, average_rating = 4 WHERE id IN (?, ?)", first.getId(),
                second.getId());

        mockMvc.perform(get("/api/artists/{name}/stats", artist))
                .andExpect(jsonPath("$.reviewCount").value(4))
                .andExpect(jsonPath("$.averageRating").value(3.5));
    }

    @Test
    void 리뷰된_곡이_없으면_모두_0이다() throws Exception {
        mockMvc.perform(get("/api/artists/{name}/stats", "없는 가수 " + SEQUENCE.incrementAndGet()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reviewCount").value(0))
                .andExpect(jsonPath("$.averageRating").value(0.0))
                .andExpect(jsonPath("$.trackCount").value(0));
    }

    private Song saveSong(String artist, long reviewCount, double averageRating) {
        long sequence = SEQUENCE.incrementAndGet();
        Song song = new Song();
        song.setItunesTrackId(sequence);
        song.setTitle("곡 " + sequence);
        song.setArtist(artist);
        song.applyReviewStats(reviewCount, averageRating);
        return songRepository.save(song);
    }
}
