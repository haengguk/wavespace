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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class LikedStateApiIntegrationTests {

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

    private String authorToken;
    private String viewerToken;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        authorToken = newUserToken();
        viewerToken = newUserToken();
    }

    @Test
    void 리뷰_목록은_내가_누른_리뷰만_liked를_true로_준다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long likedId = createReview(authorToken, trackId);
        long otherId = createReview(viewerToken, trackId);
        authorized(post("/api/reviews/" + likedId + "/like"), viewerToken, null).andExpect(status().isOk());
        long songId = songIdOf(likedId);

        authorized(get("/api/reviews").param("songId", String.valueOf(songId)), viewerToken, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(likedId)).value(true))
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(otherId)).value(false));
        authorized(get("/api/songs/" + songId + "/reviews"), viewerToken, null)
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(likedId)).value(true))
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(otherId)).value(false));
        // 정렬 없이는 공유 DB의 임의 10건이 오므로 최신순 지정
        authorized(get("/api/reviews").param("sort", "id,desc"), viewerToken, null)
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(likedId)).value(true));
    }

    @Test
    void 비로그인이면_모든_리뷰의_liked가_false이다() throws Exception {
        long reviewId = createReview(authorToken, SEQUENCE.incrementAndGet());
        authorized(post("/api/reviews/" + reviewId + "/like"), viewerToken, null).andExpect(status().isOk());
        long songId = songIdOf(reviewId);

        mockMvc.perform(get("/api/reviews").param("songId", String.valueOf(songId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].liked").value(false));
    }

    @Test
    void 좋아요를_다시_누르면_liked가_false로_돌아온다() throws Exception {
        long reviewId = createReview(authorToken, SEQUENCE.incrementAndGet());
        long songId = songIdOf(reviewId);
        authorized(post("/api/reviews/" + reviewId + "/like"), viewerToken, null);
        authorized(post("/api/reviews/" + reviewId + "/like"), viewerToken, null);

        authorized(get("/api/reviews").param("songId", String.valueOf(songId)), viewerToken, null)
                .andExpect(jsonPath("$.content[0].liked").value(false))
                .andExpect(jsonPath("$.content[0].likeCount").value(0));
    }

    @Test
    void 리뷰_수정_응답에도_내_좋아요_여부가_담긴다() throws Exception {
        long reviewId = createReview(authorToken, SEQUENCE.incrementAndGet());
        authorized(post("/api/reviews/" + reviewId + "/like"), authorToken, null);

        authorized(put("/api/reviews/" + reviewId), authorToken, """
                {"rating":5,"comment":"수정"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liked").value(true));
    }

    @Test
    void 게시글_목록과_상세는_내가_누른_글만_liked를_true로_준다() throws Exception {
        long likedId = createPost(authorToken, "누른 글");
        long otherId = createPost(authorToken, "안 누른 글");
        authorized(post("/api/board/" + likedId + "/like"), viewerToken, null).andExpect(status().isOk());

        authorized(get("/api/board").param("size", "50"), viewerToken, null)
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(likedId)).value(true))
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(otherId)).value(false));
        authorized(get("/api/board").param("size", "50"), viewerToken, null)
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(likedId)).value(true));
        authorized(get("/api/board/" + likedId), viewerToken, null)
                .andExpect(jsonPath("$.liked").value(true));
        authorized(get("/api/board/" + otherId), viewerToken, null)
                .andExpect(jsonPath("$.liked").value(false));
        mockMvc.perform(get("/api/board/" + likedId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liked").value(false));
    }

    @Test
    void 댓글_목록은_내가_누른_댓글만_liked를_true로_준다() throws Exception {
        long postId = createPost(authorToken, "댓글 글");
        long likedId = createComment(authorToken, postId, "누른 댓글");
        long otherId = createComment(authorToken, postId, "안 누른 댓글");
        authorized(post("/api/board/" + postId + "/comments/" + likedId + "/like"), viewerToken, null)
                .andExpect(status().isOk());

        authorized(get("/api/board/" + postId + "/comments"), viewerToken, null)
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(likedId)).value(true))
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(otherId)).value(false));
        mockMvc.perform(get("/api/board/" + postId + "/comments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(likedId)).value(false));
    }

    @Test
    void 댓글_좋아요_응답은_다른_사용자의_좋아요까지_반영된_상태와_개수를_준다() throws Exception {
        long postId = createPost(authorToken, "댓글 좋아요 응답 글");
        long commentId = createComment(authorToken, postId, "좋아요 받을 댓글");
        String likeUrl = "/api/board/" + postId + "/comments/" + commentId + "/like";

        authorized(post(likeUrl), authorToken, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liked").value(true))
                .andExpect(jsonPath("$.likeCount").value(1));
        authorized(post(likeUrl), viewerToken, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liked").value(true))
                .andExpect(jsonPath("$.likeCount").value(2));
        authorized(post(likeUrl), authorToken, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liked").value(false))
                .andExpect(jsonPath("$.likeCount").value(1));

        authorized(get("/api/board/" + postId + "/comments"), viewerToken, null)
                .andExpect(jsonPath("$.content[?(@.id==%d)].likeCount".formatted(commentId)).value(1))
                .andExpect(jsonPath("$.content[?(@.id==%d)].liked".formatted(commentId)).value(true));
    }

    @Test
    void 내_리뷰_목록에도_좋아요_여부가_담긴다() throws Exception {
        long reviewId = createReview(authorToken, SEQUENCE.incrementAndGet());
        authorized(post("/api/reviews/" + reviewId + "/like"), authorToken, null);

        authorized(get("/api/users/me/reviews"), authorToken, null)
                .andExpect(jsonPath("$[?(@.id==%d)].liked".formatted(reviewId)).value(true));
    }

    private String newUserToken() {
        User user = userRepository.save(new User("liked-state-" + SEQUENCE.incrementAndGet(), "encoded"));
        return jwtUtil.createJwtToken(user.getId());
    }

    private long createReview(String token, long itunesTrackId) throws Exception {
        return idOf(authorized(post("/api/reviews"), token, """
                {"itunesTrackId":%d,"title":"Test Song","artist":"Test Artist","rating":4,"comment":"감상"}
                """.formatted(itunesTrackId)).andExpect(status().isCreated()));
    }

    private long createPost(String token, String title) throws Exception {
        return idOf(authorized(post("/api/board"), token, """
                {"title":"%s","content":"내용"}
                """.formatted(title)).andExpect(status().isCreated()));
    }

    private long createComment(String token, long postId, String comment) throws Exception {
        return idOf(authorized(post("/api/board/" + postId + "/comments"), token, """
                {"comment":"%s"}
                """.formatted(comment)).andExpect(status().isCreated()));
    }

    private long songIdOf(long reviewId) throws Exception {
        JsonNode reviews = json(authorized(get("/api/users/me/reviews"), authorToken, null));
        for (JsonNode review : reviews) {
            if (review.get("id").asLong() == reviewId) {
                return review.get("songId").asLong();
            }
        }
        throw new IllegalStateException("작성한 리뷰를 찾지 못했습니다.");
    }

    private long idOf(ResultActions result) throws Exception {
        return json(result).get("id").asLong();
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request, String token, String body) throws Exception {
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
