package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.concurrent.atomic.AtomicLong;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class SongPostsApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User author;
    private String token;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        author = userRepository.save(new User("song-posts-" + SEQUENCE.incrementAndGet(), "encoded"));
        token = jwtUtil.createJwtToken(author.getId());
    }

    @Test
    void 비로그인도_곡을_첨부한_글을_최신순으로_조회한다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        JsonNode first = createSongPost(trackId, "첫 추천");
        long songId = first.get("songId").asLong();
        long secondId = createSongPost(trackId, "둘째 추천").get("id").asLong();

        mockMvc.perform(get("/api/songs/" + songId + "/posts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].id").value(secondId))
                .andExpect(jsonPath("$[0].title").value("둘째 추천"))
                .andExpect(jsonPath("$[0].username").value(author.getUsername()))
                .andExpect(jsonPath("$[0].userId").value(author.getId()))
                .andExpect(jsonPath("$[0].content").doesNotExist());
    }

    @Test
    void 다른_곡의_글과_곡_없는_글은_섞이지_않는다() throws Exception {
        JsonNode mine = createSongPost(SEQUENCE.incrementAndGet(), "이 곡 추천");
        createSongPost(SEQUENCE.incrementAndGet(), "다른 곡 추천");
        createPlainPost("곡 없는 글");

        mockMvc.perform(get("/api/songs/" + mine.get("songId").asLong() + "/posts"))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].title").value("이 곡 추천"));
    }

    @Test
    void 삭제한_글은_제외한다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        JsonNode removed = createSongPost(trackId, "지울 글");
        createSongPost(trackId, "남길 글");
        authorized(delete("/api/board/" + removed.get("id").asLong()), null).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/songs/" + removed.get("songId").asLong() + "/posts"))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].title").value("남길 글"));
    }

    @Test
    void size로_개수를_제한한다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long songId = createSongPost(trackId, "추천 0").get("songId").asLong();
        for (int index = 1; index < 4; index++) {
            createSongPost(trackId, "추천 " + index);
        }

        mockMvc.perform(get("/api/songs/" + songId + "/posts").param("size", "2"))
                .andExpect(jsonPath("$", hasSize(2)));
        mockMvc.perform(get("/api/songs/" + songId + "/posts").param("size", "0"))
                .andExpect(jsonPath("$", hasSize(1)));
    }

    @Test
    void 첨부한_글이_없는_곡은_빈_목록이고_없는_곡은_404이다() throws Exception {
        long songId = createSongPost(SEQUENCE.incrementAndGet(), "지울 글").get("songId").asLong();
        long postId = objectMapper.readTree(mockMvc.perform(get("/api/songs/" + songId + "/posts"))
                .andReturn().getResponse().getContentAsString()).get(0).get("id").asLong();
        authorized(delete("/api/board/" + postId), null).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/songs/" + songId + "/posts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
        mockMvc.perform(get("/api/songs/" + Long.MAX_VALUE + "/posts"))
                .andExpect(status().isNotFound());
    }

    private JsonNode createSongPost(long itunesTrackId, String title) throws Exception {
        return json(authorized(post("/api/board"), """
                {"title":"%s","content":"내용","itunesTrackId":%d}
                """.formatted(title, itunesTrackId)).andExpect(status().isCreated()));
    }

    private void createPlainPost(String title) throws Exception {
        authorized(post("/api/board"), """
                {"title":"%s","content":"내용"}
                """.formatted(title)).andExpect(status().isCreated());
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request, String body) throws Exception {
        request.header("Authorization", "Bearer " + token);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }

    private JsonNode json(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
    }
}
