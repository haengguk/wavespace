package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

import java.util.concurrent.atomic.AtomicLong;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class ArtistTopTracksApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private SongRepository songRepository;

    @Test
    void 같은_곡의_싱글판과_앨범판은_리뷰가_많은_쪽_하나만_인기_곡에_나온다() throws Exception {
        String artist = "중복 가수 " + SEQUENCE.incrementAndGet();
        Song single = saveSong(artist, "Thunder", 2, 4.9);
        Song album = saveSong(artist, "Thunder (Album Version)", 5, 3.5);
        Song other = saveSong(artist, "Enemy", 1, 4.0);

        mockMvc.perform(get("/api/artists/{name}/top-tracks", artist))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(other.getId()))
                .andExpect(jsonPath("$[1].id").value(album.getId()))
                .andExpect(jsonPath("$[?(@.id == " + single.getId() + ")]").isEmpty());
    }

    @Test
    void 공동_아티스트의_표기_순서만_다른_같은_곡도_하나만_나온다() throws Exception {
        String lead = "공동 가수 " + SEQUENCE.incrementAndGet();
        Song first = saveSong(lead + ", JID, Arcane & League of Legends Music", "Enemy", 2, 4.0);
        Song second = saveSong(lead + ", JID, League of Legends Music & Arcane", "Enemy", 5, 3.0);

        mockMvc.perform(get("/api/artists/{name}/top-tracks", lead))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(second.getId()))
                .andExpect(jsonPath("$[?(@.id == " + first.getId() + ")]").isEmpty());
    }

    @Test
    void 중복을_묶은_뒤에도_최대_10곡을_돌려준다() throws Exception {
        String artist = "많은 곡 가수 " + SEQUENCE.incrementAndGet();
        for (int index = 0; index < 12; index++) {
            saveSong(artist, "곡 " + index, 1, 4.0);
            saveSong(artist, "곡 " + index + " (Single)", 1, 3.0);
        }

        mockMvc.perform(get("/api/artists/{name}/top-tracks", artist))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(10));
    }

    @Test
    void 통계의_곡_수도_같은_곡을_하나로_센다() throws Exception {
        String artist = "통계 중복 가수 " + SEQUENCE.incrementAndGet();
        saveSong(artist, "Thunder", 5, 3.5);
        saveSong(artist, "Thunder (Single Version)", 2, 4.9);
        saveSong(artist, "Enemy", 1, 4.0);

        mockMvc.perform(get("/api/artists/{name}/stats", artist))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reviewCount").value(8))
                .andExpect(jsonPath("$.averageRating").value(3.9))
                .andExpect(jsonPath("$.trackCount").value(2));
    }

    private Song saveSong(String artist, String title, long reviewCount, double averageRating) {
        Song song = new Song();
        song.setItunesTrackId(SEQUENCE.incrementAndGet());
        song.setTitle(title);
        song.setArtist(artist);
        song.applyReviewStats(reviewCount, averageRating);
        return songRepository.save(song);
    }
}
