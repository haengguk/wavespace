package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.RankingFixture;
import io.github.haengguk.wavespace.support.SongVersionFixture;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 최소 평가 수를 1로 낮춰, 평가 1개짜리 만점이 보정 점수 때문에 위로 오지 못하는지를 따로 확인
@PostgreSqlIntegrationTest
@TestPropertySource(properties = {"wavespace.ranking.min-ratings=1", "wavespace.ranking.prior-weight=3"})
class RankingMinRatingsIntegrationTests {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private CacheManager cacheManager;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private JdbcTemplate jdbc;

    private RankingFixture fixture;

    @BeforeEach
    void setUp() {
        fixture = new RankingFixture(userRepository, songRepository, albumRepository, reviewRepository);
        cacheManager.getCache(CacheConfig.RANKINGS).clear();
    }

    @AfterEach
    void tearDown() {
        fixture.cleanUp();
        cacheManager.getCache(CacheConfig.RANKINGS).clear();
    }

    @Test
    void 평가_1개짜리_5점이_평가_많은_4_5점보다_위로_오지_않는다() throws Exception {
        List<User> users = fixture.users(35);
        Album single = fixture.album(1921, "Rock", CatalogStatus.ACTIVE);
        Album many = fixture.album(1921, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(single, users, 5.0);
        fixture.rateRepeatedly(many, users, 30, 4.5);
        // 전체 평균을 낮춰 보정이 만점 쪽으로 끌리지 않게 함
        fixture.rateRepeatedly(fixture.album(1900, "Rock", CatalogStatus.ACTIVE), users, 35, 1.0);

        MockMvcResult result = rankings(1921);

        assertThat(result.minRatings).isEqualTo(1);
        assertThat(result.itunesIds).containsExactly(many.getItunesCollectionId(), single.getItunesCollectionId());
        assertThat(result.firstAverage).isEqualTo(4.5);
    }

    @Test
    void 평가가_같은_수준이면_평균이_높은_쪽이_위에_온다() throws Exception {
        List<User> users = fixture.users(10);
        Album higher = fixture.album(1923, "Rock", CatalogStatus.ACTIVE);
        Album lower = fixture.album(1923, "Rock", CatalogStatus.ACTIVE);
        fixture.rateRepeatedly(lower, users, 10, 3.5);
        fixture.rateRepeatedly(higher, users, 10, 4.0);

        assertThat(rankings(1923).itunesIds).containsExactly(higher.getItunesCollectionId(),
                lower.getItunesCollectionId());
    }

    @Test
    void 점수와_평가_수가_같으면_먼저_저장된_앨범이_위에_온다() throws Exception {
        List<User> users = fixture.users(4);
        Album first = fixture.album(1925, "Rock", CatalogStatus.ACTIVE);
        Album second = fixture.album(1925, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(second, users, 4.0, 4.0);
        fixture.rate(first, users, 4.0, 4.0);

        assertThat(rankings(1925).itunesIds).containsExactly(first.getItunesCollectionId(),
                second.getItunesCollectionId());
    }

    @Test
    void 평가가_하나씩인_같은_곡의_두_판은_두_줄이_아니라_평가_두_개짜리_한_줄로_나온다() throws Exception {
        List<User> users = fixture.users(2);
        Song first = fixture.song("Split Song", "Artist S", 1928, "Rock", CatalogStatus.ACTIVE);
        Song second = fixture.song("Split Song", "Artist S", 1928, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(first, users.subList(0, 1), 4.0);
        fixture.rate(second, users.subList(1, 2), 5.0);
        SongVersionFixture.group(jdbc, first, second);

        mockMvc.perform(get("/api/rankings").param("type", "SONG").param("year", "1928"))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].itunesId").value(first.getItunesTrackId()))
                .andExpect(jsonPath("$.items[0].ratingCount").value(2));
    }

    private MockMvcResult rankings(int year) throws Exception {
        String content = mockMvc.perform(get("/api/rankings").param("type", "ALBUM").param("year", "" + year))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        JsonNode body = objectMapper.readTree(content);
        List<Long> ids = new ArrayList<>();
        for (JsonNode item : body.get("items")) {
            ids.add(item.get("itunesId").asLong());
        }
        double firstAverage = body.get("items").isEmpty() ? 0.0 : body.get("items").get(0).get("averageRating").asDouble();
        return new MockMvcResult(ids, body.get("minRatings").asInt(), firstAverage);
    }

    private record MockMvcResult(List<Long> itunesIds, int minRatings, double firstAverage) {
    }
}
