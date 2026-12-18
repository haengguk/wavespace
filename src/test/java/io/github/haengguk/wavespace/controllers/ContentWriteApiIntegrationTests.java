package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 운영과 같이 open-in-view가 꺼진 상태에서 HTTP 요청부터 DB 반영까지 확인한다.
@PostgreSqlIntegrationTest
class ContentWriteApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PostRepository postRepository;

    private User author;
    private String token;

    @MockitoBean
    private MusicSearchService musicSearchService;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        author = userRepository.save(new User("api-writer-" + SEQUENCE.incrementAndGet(), "encoded"));
        token = jwtUtil.createJwtToken(author.getId());
    }

    @Test
    void 리뷰를_수정하면_수정된_리뷰를_응답한다() throws Exception {
        long reviewId = createReview(SEQUENCE.incrementAndGet(), 2);

        authorized(put("/api/reviews/" + reviewId), """
                {"rating":4.5,"comment":"다시 들으니 좋다"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rating").value(4.5))
                .andExpect(jsonPath("$.comment").value("다시 들으니 좋다"))
                .andExpect(jsonPath("$.username").value(author.getUsername()));
    }

    @Test
    void 삭제한_리뷰는_목록과_좋아요에서_사라진다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long reviewId = createReview(trackId, 4);
        long songId = songIdOf(reviewId);

        authorized(delete("/api/reviews/" + reviewId), null)
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/songs/" + songId + "/reviews"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].id", not(hasItem((int) reviewId))));
        authorized(post("/api/reviews/" + reviewId + "/like"), null)
                .andExpect(status().isNotFound());
        authorized(put("/api/reviews/" + reviewId), """
                {"rating":1,"comment":"삭제 후 수정"}
                """)
                .andExpect(status().isNotFound());
    }

    @Test
    void 게시글을_수정하면_수정된_게시글을_응답한다() throws Exception {
        long postId = createPost();

        authorized(put("/api/board/" + postId), """
                {"title":"고친 제목","content":"고친 내용"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("고친 제목"))
                .andExpect(jsonPath("$.username").value(author.getUsername()));
    }

    @Test
    void 게시글을_수정할_때_곡은_보낸_경우에만_바꾸거나_뺀다() throws Exception {
        long firstTrack = SEQUENCE.incrementAndGet();
        long secondTrack = SEQUENCE.incrementAndGet();
        long postId = json(authorized(post("/api/board"), """
                {"title":"곡 첨부 글","content":"본문","itunesTrackId":%d}
                """.formatted(firstTrack))
                .andExpect(status().isCreated())).get("id").asLong();

        // 곡을 보내지 않는 예전 화면의 수정은 첨부 곡 유지
        authorized(put("/api/board/" + postId), """
                {"title":"고친 제목","content":"본문"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.songItunesTrackId").value(firstTrack));

        authorized(put("/api/board/" + postId), """
                {"title":"고친 제목","content":"본문","itunesTrackId":%d}
                """.formatted(secondTrack))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.songItunesTrackId").value(secondTrack))
                .andExpect(jsonPath("$.songTitle").value("Test Song " + secondTrack));
        mockMvc.perform(get("/api/board/" + postId))
                .andExpect(jsonPath("$.songItunesTrackId").value(secondTrack));

        authorized(put("/api/board/" + postId), """
                {"title":"고친 제목","content":"본문","removeSong":true}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.songTitle").value(nullValue()));
        mockMvc.perform(get("/api/board/" + postId))
                .andExpect(jsonPath("$.songItunesTrackId").value(nullValue()));
    }

    @Test
    void 남의_게시글에_곡을_넣으려_하면_곡을_조회하지_않고_막는다() throws Exception {
        long postId = createPost();
        User other = userRepository.save(new User("api-other-" + SEQUENCE.incrementAndGet(), "encoded"));
        long trackId = SEQUENCE.incrementAndGet();

        mockMvc.perform(put("/api/board/" + postId)
                        .header("Authorization", "Bearer " + jwtUtil.createJwtToken(other.getId()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"바꾸려는 제목","content":"본문","itunesTrackId":%d}
                                """.formatted(trackId)))
                .andExpect(status().isForbidden());

        verify(musicSearchService, never()).lookupTrack(trackId);
    }

    @Test
    void 곡을_첨부한_게시글은_곡과_아티스트의_iTunes_번호를_함께_준다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long postId = json(authorized(post("/api/board"), """
                {"title":"곡 첨부 글","content":"본문","itunesTrackId":%d}
                """.formatted(trackId))
                .andExpect(status().isCreated())).get("id").asLong();

        mockMvc.perform(get("/api/board/" + postId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.songItunesTrackId").value(trackId))
                .andExpect(jsonPath("$.songItunesArtistId").value(777))
                .andExpect(jsonPath("$.songArtist").value("Test Artist"));
    }

    @Test
    void 댓글이_달린_게시글도_삭제되고_조회에서_사라진다() throws Exception {
        long postId = createPost();
        authorized(post("/api/board/" + postId + "/comments"), """
                {"comment":"첫 댓글"}
                """)
                .andExpect(status().isCreated());

        authorized(delete("/api/board/" + postId), null)
                .andExpect(status().isNoContent());

        Post stored = postRepository.findById(postId).orElseThrow();
        assertThat(stored.getDeletedAt()).isNotNull();
        mockMvc.perform(get("/api/board/" + postId))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/board/" + postId + "/comments"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/board").param("size", "50"))
                .andExpect(jsonPath("$.content[*].id", not(hasItem((int) postId))));
        authorized(get("/api/users/me/posts"), null)
                .andExpect(jsonPath("$[*].id", not(hasItem((int) postId))));
    }

    @Test
    void 댓글을_수정하고_삭제하면_목록과_댓글수에_반영된다() throws Exception {
        long postId = createPost();
        JsonNode created = json(authorized(post("/api/board/" + postId + "/comments"), """
                {"comment":"첫 댓글"}
                """)
                .andExpect(status().isCreated()));
        long commentId = created.get("id").asLong();

        authorized(put("/api/board/" + postId + "/comments/" + commentId), """
                {"comment":"고친 댓글"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("고친 댓글"));

        authorized(delete("/api/board/" + postId + "/comments/" + commentId), null)
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/board/" + postId + "/comments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].id", not(hasItem((int) commentId))));
        mockMvc.perform(get("/api/board/" + postId))
                .andExpect(jsonPath("$.commentCount").value(0));
    }

    // DB 길이를 넘는 입력이 저장 단계에서 500이 되지 않고 안내 문구와 함께 400
    @Test
    void 글과_댓글은_정해진_길이까지만_저장한다() throws Exception {
        long postId = createPost();
        String postUrl = "/api/board/" + postId;
        String commentUrl = postUrl + "/comments";
        String longestTitle = "가".repeat(255);
        String longestContent = "나".repeat(10_000);
        String longestComment = "다".repeat(255);

        authorized(post("/api/board"), postBody(longestTitle, longestContent)).andExpect(status().isCreated());
        long commentId = json(authorized(post(commentUrl), commentBody(longestComment)).andExpect(status().isCreated()))
                .get("id").asLong();

        for (MockHttpServletRequestBuilder request : List.of(post("/api/board"), put(postUrl))) {
            authorized(request, postBody(longestTitle + "가", "본문"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("제목은 255자 이내로 입력해주세요."));
        }
        for (MockHttpServletRequestBuilder request : List.of(post("/api/board"), put(postUrl))) {
            authorized(request, postBody("제목", longestContent + "나"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("내용은 10,000자 이내로 입력해주세요."));
        }
        for (MockHttpServletRequestBuilder request : List.of(post(commentUrl), put(commentUrl + "/" + commentId))) {
            authorized(request, commentBody(longestComment + "다"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("댓글은 255자 이내로 입력해주세요."));
        }
        assertThat(postRepository.findById(postId).orElseThrow().getTitle()).isEqualTo("테스트 게시글");
    }

    private String postBody(String title, String content) throws Exception {
        return objectMapper.writeValueAsString(Map.of("title", title, "content", content));
    }

    private String commentBody(String comment) throws Exception {
        return objectMapper.writeValueAsString(Map.of("comment", comment));
    }

    private long createReview(long itunesTrackId, int rating) throws Exception {
        JsonNode body = json(authorized(post("/api/reviews"), """
                {"itunesTrackId":%d,"title":"Test Song","artist":"Test Artist","rating":%d,"comment":"첫 감상"}
                """.formatted(itunesTrackId, rating))
                .andExpect(status().isCreated()));
        return body.get("id").asLong();
    }

    private long songIdOf(long reviewId) throws Exception {
        JsonNode reviews = json(authorized(get("/api/users/me/reviews"), null));
        for (JsonNode review : reviews) {
            if (review.get("id").asLong() == reviewId) {
                return review.get("songId").asLong();
            }
        }
        throw new IllegalStateException("작성한 리뷰를 찾지 못했습니다.");
    }

    private long createPost() throws Exception {
        JsonNode body = json(authorized(post("/api/board"), """
                {"title":"테스트 게시글","content":"본문"}
                """)
                .andExpect(status().isCreated()));
        return body.get("id").asLong();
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
