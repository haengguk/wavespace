package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasItems;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class SongGenresApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private SongRepository songRepository;

    @Test
    void 비로그인도_장르별_곡_수를_조회하고_대소문자_표기는_하나로_묶는다() throws Exception {
        String genre = "Genre" + SEQUENCE.incrementAndGet();
        saveSong(genre);
        saveSong(genre.toUpperCase());
        saveSong(genre);

        String body = mockMvc.perform(get("/api/songs/genres"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        List<JsonNode> matched = new ArrayList<>();
        objectMapper.readTree(body).forEach(node -> {
            if (node.get("genre").asText().equalsIgnoreCase(genre)) {
                matched.add(node);
            }
        });

        assertThat(matched).hasSize(1);
        assertThat(matched.get(0).get("songCount").asLong()).isEqualTo(3);
    }

    @Test
    void 장르가_없거나_빈_곡은_목록에서_제외한다() throws Exception {
        saveSong(null);
        saveSong("");

        mockMvc.perform(get("/api/songs/genres"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.genre == null || @.genre == '')]", empty()));
    }

    @Test
    void 곡_수가_많은_장르가_먼저_나오고_최대_50개까지만_돌려준다() throws Exception {
        String popular = "Popular" + SEQUENCE.incrementAndGet();
        for (int index = 0; index < 4; index++) {
            saveSong(popular);
        }

        mockMvc.perform(get("/api/songs/genres"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(lessThanOrEqualTo(50))))
                .andExpect(jsonPath("$[0].songCount").value(greaterThanOrEqualTo(4)));
    }

    @Test
    void 선호_장르_코드로_찾으면_영문과_한국_스토어_표기를_한데_묶는다() throws Exception {
        long english = saveSong("Ballad");
        long korean = saveSong("발라드");
        long other = saveSong("Jazz");

        mockMvc.perform(get("/api/songs/search").param("genreCode", "BALLAD").param("size", "100"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].itunesTrackId", hasItems(english, korean)))
                .andExpect(jsonPath("$.content[*].itunesTrackId", not(hasItem(other))));
    }

    @Test
    void 모르는_선호_장르_코드는_거절한다() throws Exception {
        mockMvc.perform(get("/api/songs/search").param("genreCode", "Alternative"))
                .andExpect(status().isBadRequest());
    }

    private long saveSong(String genre) {
        long sequence = SEQUENCE.incrementAndGet();
        Song song = new Song();
        song.setItunesTrackId(sequence);
        song.setTitle("곡 " + sequence);
        song.setArtist("가수");
        song.setGenre(genre);
        songRepository.save(song);
        return sequence;
    }
}
