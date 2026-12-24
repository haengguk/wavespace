package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.SongVersionFixture;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
@Transactional
class FeaturedSongApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());
    // 추천 목록에 있는 곡(EVERYTHING, Pink + White)
    private static final long FIRST_PICK = 1242155576L;
    private static final long SECOND_PICK = 1146195714L;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private JdbcTemplate jdbc;

    // 다른 테스트가 남긴 평가로 인기 곡이 되지 않게 비움. 테스트가 끝나면 되돌려짐
    @BeforeEach
    void setUp() {
        jdbc.update("UPDATE songs SET review_count = 0, average_rating = 0");
    }

    @Test
    void 평가가_모자라면_추천_곡만_주고_평가한_곡이나_차트_곡을_섞지_않는다() throws Exception {
        Song first = save(FIRST_PICK, 0, 0.0);
        Song second = save(SECOND_PICK, 1, 0.5);
        for (int index = 0; index < 5; index++) {
            save(SEQUENCE.incrementAndGet(), 3, 5.0);
        }
        save(SEQUENCE.incrementAndGet(), 1, 5.0);

        JsonNode body = featured("");

        assertThat(body.get("kind").asText()).isEqualTo("RECOMMENDED");
        assertThat(ids(body)).containsExactlyInAnyOrder(first.getId(), second.getId());
    }

    @Test
    void 두_명_이상_평가한_곡이_여섯_곡이면_평가가_많은_순의_인기_곡으로_바뀐다() throws Exception {
        save(FIRST_PICK, 0, 0.0);
        List<Long> expected = new ArrayList<>();
        for (int count = 7; count >= 3; count--) {
            expected.add(save(SEQUENCE.incrementAndGet(), count, 3.0).getId());
        }
        long lower = save(SEQUENCE.incrementAndGet(), 2, 4.0).getId();
        long higher = save(SEQUENCE.incrementAndGet(), 2, 4.5).getId();
        expected.add(higher);
        save(SEQUENCE.incrementAndGet(), 1, 5.0);

        JsonNode body = featured("");

        assertThat(body.get("kind").asText()).isEqualTo("POPULAR");
        assertThat(ids(body)).containsExactlyElementsOf(expected);
        // 적게 달라고 해도 종류는 같고, 넉넉히 달라고 해도 한 명만 평가한 곡으로 채우지 않음
        assertThat(featured("?size=4").get("kind").asText()).isEqualTo("POPULAR");
        assertThat(ids(featured("?size=4"))).containsExactlyElementsOf(expected.subList(0, 4));
        expected.add(lower);
        assertThat(ids(featured("?size=100"))).containsExactlyElementsOf(expected);
    }

    @Test
    void 스토어에서_내려간_곡은_추천과_인기_모두에서_뺀다() throws Exception {
        Song active = save(FIRST_PICK, 0, 0.0);
        remove(save(SECOND_PICK, 0, 0.0));
        for (int index = 0; index < 6; index++) {
            remove(save(SEQUENCE.incrementAndGet(), 9, 5.0));
        }

        JsonNode body = featured("");

        assertThat(body.get("kind").asText()).isEqualTo("RECOMMENDED");
        assertThat(ids(body)).containsExactly(active.getId());
    }

    // 판마다 평가 수가 똑같이 저장돼 있어, 따로 세면 세 곡으로 여섯 곡을 채운 것처럼 보임
    @Test
    void 같은_곡의_다른_판은_인기_곡_수에도_목록에도_한_번만_센다() throws Exception {
        Song pick = save(FIRST_PICK, 0, 0.0);
        List<Song> shown = new ArrayList<>();
        for (int count = 9; count > 6; count--) {
            Song first = save(SEQUENCE.incrementAndGet(), 0, 0.0);
            Song second = save(SEQUENCE.incrementAndGet(), 0, 0.0);
            SongVersionFixture.group(jdbc, first, second);
            jdbc.update("UPDATE songs SET review_count = ?, average_rating = 4 WHERE id IN (?, ?)", count,
                    first.getId(), second.getId());
            shown.add(first);
        }

        assertThat(featured("").get("kind").asText()).isEqualTo("RECOMMENDED");
        assertThat(ids(featured(""))).containsExactly(pick.getId());

        for (int count = 6; count > 3; count--) {
            shown.add(save(SEQUENCE.incrementAndGet(), count, 4.0));
        }
        assertThat(featured("").get("kind").asText()).isEqualTo("POPULAR");
        assertThat(ids(featured("?size=12"))).containsExactlyElementsOf(shown.stream().map(Song::getId).toList());
    }

    private JsonNode featured(String query) throws Exception {
        return objectMapper.readTree(mockMvc.perform(get("/api/songs/featured" + query))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    private List<Long> ids(JsonNode body) {
        List<Long> ids = new ArrayList<>();
        body.get("songs").forEach(song -> ids.add(song.get("id").asLong()));
        return ids;
    }

    private Song save(long itunesTrackId, long reviewCount, double averageRating) {
        Song song = new Song();
        song.setItunesTrackId(itunesTrackId);
        song.setTitle("곡 " + itunesTrackId);
        song.setArtist("가수");
        song.setGenre("Pop");
        song.applyReviewStats(reviewCount, averageRating);
        return songRepository.saveAndFlush(song);
    }

    private void remove(Song song) {
        song.setCatalogStatus(CatalogStatus.REMOVED);
        songRepository.saveAndFlush(song);
    }
}
