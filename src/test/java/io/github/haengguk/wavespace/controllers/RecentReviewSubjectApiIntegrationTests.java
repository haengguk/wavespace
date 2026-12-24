package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.SongVersionFixture;
import io.github.haengguk.wavespace.support.RankingFixture;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 다른 테스트가 남긴 리뷰보다 늘 앞에 오도록 이 클래스의 평가 시각은 먼 미래로 둠
@PostgreSqlIntegrationTest
class RecentReviewSubjectApiIntegrationTests {

    private static final LocalDateTime BASE = LocalDateTime.of(2090, 1, 1, 0, 0);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private JdbcTemplate jdbc;

    private RankingFixture fixture;

    @BeforeEach
    void setUp() {
        fixture = new RankingFixture(userRepository, songRepository, albumRepository, reviewRepository,
                artistRepository);
    }

    @AfterEach
    void tearDown() {
        fixture.cleanUp();
    }

    @Test
    void 가장_최근에_평가된_앨범부터_한_번씩만_나온다() throws Exception {
        List<User> users = fixture.users(2);
        Album first = fixture.album(2020, "Rock", CatalogStatus.ACTIVE);
        Album second = fixture.album(2021, "Rock", CatalogStatus.ACTIVE);
        List<Review> firstReviews = fixture.rate(first, users, 4.0, 5.0);
        at(firstReviews.get(0), 1);
        at(fixture.rate(second, users, 3.0).get(0), 2);
        at(firstReviews.get(1), 3);

        assertThat(recentIds("ALBUM", 2))
                .containsExactly(first.getItunesCollectionId(), second.getItunesCollectionId());
    }

    @Test
    void 지운_평가와_스토어에서_내려간_앨범은_빠진다() throws Exception {
        List<User> users = fixture.users(1);
        Album shown = fixture.album(2020, "Rock", CatalogStatus.ACTIVE);
        Album deleted = fixture.album(2020, "Rock", CatalogStatus.ACTIVE);
        Album gone = fixture.album(2020, "Rock", CatalogStatus.UNAVAILABLE);
        at(fixture.rate(shown, users, 4.0).get(0), 1);
        Review removed = at(fixture.rate(deleted, users, 4.0).get(0), 2);
        fixture.markDeleted(removed);
        at(fixture.rate(gone, users, 4.0).get(0), 3);

        assertThat(recentIds("ALBUM", 1)).containsExactly(shown.getItunesCollectionId());
    }

    @Test
    void 아티스트는_이름과_평균_평가_수를_함께_돌려준다() throws Exception {
        List<User> users = fixture.users(2);
        Artist artist = fixture.artist("검정치마");
        fixture.rate(artist, users, 4.0, 5.0).forEach(review -> at(review, 1));

        JsonNode item = recent("ARTIST", 1).get(0);

        assertThat(item.get("type").asText()).isEqualTo("ARTIST");
        assertThat(item.get("itunesId").asLong()).isEqualTo(artist.getItunesArtistId());
        assertThat(item.get("title").asText()).isEqualTo("검정치마");
        assertThat(item.get("averageRating").asDouble()).isEqualTo(4.5);
        assertThat(item.get("reviewCount").asInt()).isEqualTo(2);
    }

    @Test
    void 곡은_별점만_남긴_평가도_포함한다() throws Exception {
        Song song = fixture.song("Creep", "Radiohead", 1992, "Rock", CatalogStatus.ACTIVE);
        at(fixture.rate(song, fixture.users(1), 4.5).get(0), 1);

        JsonNode item = recent("SONG", 1).get(0);

        assertThat(item.get("itunesId").asLong()).isEqualTo(song.getItunesTrackId());
        assertThat(item.get("artist").asText()).isEqualTo("Radiohead");
    }

    @Test
    void 같은_곡의_다른_판에_남긴_평가는_가장_최근_평가로_한_번만_나온다() throws Exception {
        List<User> users = fixture.users(2);
        Song first = fixture.song("Heavy Serenade", "NMIXX", 2026, "K-Pop", CatalogStatus.ACTIVE);
        Song second = fixture.song("Heavy Serenade", "NMIXX", 2026, "K-Pop", CatalogStatus.ACTIVE);
        Song other = fixture.song("Creep", "Radiohead", 1992, "Rock", CatalogStatus.ACTIVE);
        at(fixture.rate(first, users.subList(0, 1), 4.0).get(0), 1);
        at(fixture.rate(other, users.subList(0, 1), 4.0).get(0), 2);
        at(fixture.rate(second, users.subList(1, 2), 5.0).get(0), 3);
        SongVersionFixture.group(jdbc, first, second);

        assertThat(recentIds("SONG", 2)).containsExactly(first.getItunesTrackId(), other.getItunesTrackId());
    }

    @Test
    void 모르는_종류는_거절한다() throws Exception {
        mockMvc.perform(get("/api/reviews/recent-subjects").param("type", "PODCAST"))
                .andExpect(status().isBadRequest());
    }

    private Review at(Review review, int minutes) {
        review.setCreatedAt(BASE.plusMinutes(minutes));
        return reviewRepository.save(review);
    }

    private List<Long> recentIds(String type, int size) throws Exception {
        List<Long> ids = new ArrayList<>();
        recent(type, size).forEach(item -> ids.add(item.get("itunesId").asLong()));
        return ids;
    }

    private JsonNode recent(String type, int size) throws Exception {
        String body = mockMvc.perform(get("/api/reviews/recent-subjects")
                        .param("type", type).param("size", String.valueOf(size)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }
}
