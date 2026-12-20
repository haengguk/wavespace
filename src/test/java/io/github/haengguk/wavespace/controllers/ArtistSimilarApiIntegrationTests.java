package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarWriter;
import io.github.haengguk.wavespace.services.catalog.ArtistSimilarWriter.SimilarLookup;
import io.github.haengguk.wavespace.services.catalog.ListenBrainzClient;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 만든 사용자·아티스트에 딸린 행만 지움
@PostgreSqlIntegrationTest
class ArtistSimilarApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000_000L + 8_000_000_000L);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private NamedParameterJdbcTemplate jdbcTemplate;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ArtistSimilarWriter writer;

    @MockitoBean
    private ListenBrainzClient listenBrainzClient;
    @MockitoBean
    private ArtistSimilarOnDemandService onDemand;

    private final List<Long> userIds = new ArrayList<>();
    private final List<Long> itunesArtistIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        reset(listenBrainzClient, onDemand);
        when(listenBrainzClient.configured()).thenReturn(true);
    }

    @AfterEach
    void tearDown() {
        Map<String, Object> params = Map.of("users", userIds.isEmpty() ? List.of(-1L) : userIds,
                "artists", itunesArtistIds);
        jdbcTemplate.update("DELETE FROM activities WHERE actor_id IN (:users)", params);
        jdbcTemplate.update("DELETE FROM reviews WHERE user_id IN (:users)", params);
        jdbcTemplate.update("DELETE FROM artists WHERE itunes_artist_id IN (:artists)", params);
        jdbcTemplate.update("DELETE FROM users WHERE id IN (:users)", params);
    }

    @Test
    void 연결된_아티스트만_순서대로_평가_집계와_함께_돌려주고_수집을_요청한다() throws Exception {
        Artist main = artist("기준 가수");
        Artist rated = artist("평가된 가수");
        Artist plain = artist("평가 없는 가수");
        writer.replace(main.getId(), List.of(
                new SimilarLookup(mbid(), "Rated", 90, rated.getId()),
                new SimilarLookup(mbid(), "Unknown", 80, null),
                new SimilarLookup(mbid(), "Plain", 70, plain.getId())), List.of(), LocalDateTime.now());
        rate(rated, newUser("sim-a"), 4);
        rate(rated, newUser("sim-b"), 3);

        JsonNode body = similar(main.getName(), main.getItunesArtistId());

        assertThat(body.get("status").asText()).isEqualTo("FOUND");
        JsonNode items = body.get("items");
        assertThat(items).hasSize(2);
        assertThat(items.get(0).get("itunesArtistId").asLong()).isEqualTo(rated.getItunesArtistId());
        assertThat(items.get(0).get("name").asText()).isEqualTo("평가된 가수");
        assertThat(items.get(0).get("reviewCount").asLong()).isEqualTo(2);
        assertThat(items.get(0).get("averageRating").asDouble()).isEqualTo(3.5);
        assertThat(items.get(1).get("name").asText()).isEqualTo("평가 없는 가수");
        assertThat(items.get(1).get("reviewCount").asLong()).isZero();
        assertThat(items.get(1).get("averageRating").asDouble()).isZero();
        verify(onDemand).request(any(Artist.class));
    }

    @Test
    void 서로_비슷하다고_꼽는_아티스트가_먼저이고_한쪽만_꼽은_인기_아티스트는_맨_뒤다() throws Exception {
        Artist main = artist("기준 가수");
        Artist popular = artist("누구나 듣는 가수");
        Artist unknown = artist("목록을 아직 모르는 가수");
        Artist far = artist("서로 꼽지만 먼 가수");
        Artist close = artist("서로 꼽는 가까운 가수");
        writer.replace(main.getId(), List.of(
                new SimilarLookup(mbid(), "Popular", 90, popular.getId()),
                new SimilarLookup(mbid(), "Unknown", 80, unknown.getId()),
                new SimilarLookup(mbid(), "Far", 70, far.getId()),
                new SimilarLookup(mbid(), "Close", 60, close.getId())), List.of(), LocalDateTime.now());
        writer.replace(popular.getId(), List.of(new SimilarLookup(mbid(), "Far", 90, far.getId())), List.of(),
                LocalDateTime.now());
        writer.replace(far.getId(), List.of(
                new SimilarLookup(mbid(), "Popular", 90, popular.getId()),
                new SimilarLookup(mbid(), "Unknown", 80, unknown.getId()),
                new SimilarLookup(mbid(), "Main", 70, main.getId())), List.of(), LocalDateTime.now());
        writer.replace(close.getId(), List.of(new SimilarLookup(mbid(), "Main", 90, main.getId())), List.of(),
                LocalDateTime.now());

        JsonNode items = similar(main.getName(), main.getItunesArtistId()).get("items");

        assertThat(items).extracting(item -> item.get("name").asText()).containsExactly("서로 꼽는 가까운 가수",
                "서로 꼽지만 먼 가수", "목록을 아직 모르는 가수", "누구나 듣는 가수");
    }

    @Test
    void 처음_보는_아티스트는_PENDING이고_모르는_ID는_NONE() throws Exception {
        Artist fresh = artist("새 가수");

        JsonNode pending = similar(fresh.getName(), fresh.getItunesArtistId());
        assertThat(pending.get("status").asText()).isEqualTo("PENDING");
        assertThat(pending.get("items")).isEmpty();

        JsonNode unknown = similar("없는 가수", SEQUENCE.incrementAndGet());
        assertThat(unknown.get("status").asText()).isEqualTo("NONE");
        assertThat(unknown.get("items")).isEmpty();
    }

    @Test
    void 수집_설정이_없으면_DISABLED이고_큐에_넣지_않는다() throws Exception {
        when(listenBrainzClient.configured()).thenReturn(false);
        Artist main = artist("기준 가수");

        JsonNode body = similar(main.getName(), main.getItunesArtistId());

        assertThat(body.get("status").asText()).isEqualTo("DISABLED");
        assertThat(body.get("items")).isEmpty();
        verify(onDemand, never()).request(any(Artist.class));
    }

    private JsonNode similar(String name, long itunesArtistId) throws Exception {
        ResultActions result = mockMvc.perform(get("/api/artists/{name}/similar", name)
                .param("artistId", String.valueOf(itunesArtistId))).andExpect(status().isOk());
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
    }

    private void rate(Artist artist, User user, int rating) throws Exception {
        mockMvc.perform(post("/api/artists/{name}/reviews", artist.getName())
                        .param("artistId", String.valueOf(artist.getItunesArtistId()))
                        .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\":" + rating + "}"))
                .andExpect(status().isCreated());
    }

    private Artist artist(String name) {
        long itunesArtistId = SEQUENCE.incrementAndGet();
        itunesArtistIds.add(itunesArtistId);
        return artistRepository.saveAndFlush(new Artist(itunesArtistId, name));
    }

    private User newUser(String prefix) {
        User user = userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet() % 100_000, "encoded"));
        userIds.add(user.getId());
        return user;
    }

    private static String mbid() {
        return UUID.randomUUID().toString();
    }
}
