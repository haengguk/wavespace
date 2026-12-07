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
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.concurrent.atomic.AtomicLong;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class PublicProfileApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User author;
    private String authorToken;
    private String viewerToken;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        author = userRepository.save(new User("public-author-" + SEQUENCE.incrementAndGet(), "encoded"));
        authorToken = jwtUtil.createJwtToken(author.getId());
        User viewer = userRepository.save(new User("public-viewer-" + SEQUENCE.incrementAndGet(), "encoded"));
        viewerToken = jwtUtil.createJwtToken(viewer.getId());
    }

    @Test
    void 비로그인도_공개_프로필을_조회하고_개인정보는_담기지_않는다() throws Exception {
        createReview(SEQUENCE.incrementAndGet());
        createPost("글");

        mockMvc.perform(get("/api/users/" + author.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(author.getId()))
                .andExpect(jsonPath("$.username").value(author.getUsername()))
                .andExpect(jsonPath("$.reviewCount").value(1))
                .andExpect(jsonPath("$.postCount").value(1))
                .andExpect(jsonPath("$.password").doesNotExist())
                .andExpect(jsonPath("$.email").doesNotExist());
    }

    @Test
    void 삭제한_리뷰와_게시글은_개수와_목록에서_빠진다() throws Exception {
        long reviewId = createReview(SEQUENCE.incrementAndGet());
        long keptReviewId = createReview(SEQUENCE.incrementAndGet());
        long postId = createPost("지울 글");
        long keptPostId = createPost("남길 글");
        authorized(delete("/api/reviews/" + reviewId), authorToken, null).andExpect(status().isNoContent());
        authorized(delete("/api/board/" + postId), authorToken, null).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/users/" + author.getId()))
                .andExpect(jsonPath("$.reviewCount").value(1))
                .andExpect(jsonPath("$.postCount").value(1));
        mockMvc.perform(get("/api/users/" + author.getId() + "/reviews"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].id").value(keptReviewId))
                .andExpect(jsonPath("$.content[0].songTitle").exists());
        mockMvc.perform(get("/api/users/" + author.getId() + "/posts"))
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].id").value(keptPostId));
    }

    @Test
    void 공개_리뷰_목록은_로그인한_조회자의_좋아요_여부를_담는다() throws Exception {
        long reviewId = createReview(SEQUENCE.incrementAndGet());
        authorized(post("/api/reviews/" + reviewId + "/like"), viewerToken, null).andExpect(status().isOk());

        authorized(get("/api/users/" + author.getId() + "/reviews"), viewerToken, null)
                .andExpect(jsonPath("$.content[0].liked").value(true));
        mockMvc.perform(get("/api/users/" + author.getId() + "/reviews"))
                .andExpect(jsonPath("$.content[0].liked").value(false));
    }

    @Test
    void 다른_사용자의_글은_목록에_섞이지_않는다() throws Exception {
        createPost("내 글");
        long otherPostId = idOf(authorized(post("/api/board"), viewerToken, """
                {"title":"남의 글","content":"내용"}
                """));

        mockMvc.perform(get("/api/users/" + author.getId() + "/posts"))
                .andExpect(jsonPath("$.content[*].id", not(hasItem((int) otherPostId))));
    }

    @Test
    void 없는_사용자는_404이다() throws Exception {
        mockMvc.perform(get("/api/users/" + Long.MAX_VALUE)).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/users/" + Long.MAX_VALUE + "/reviews")).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/users/" + Long.MAX_VALUE + "/posts")).andExpect(status().isNotFound());
    }

    @Test
    void 탈퇴한_사용자는_404이다() throws Exception {
        createReview(SEQUENCE.incrementAndGet());
        // 탈퇴 처리는 지연 로딩 컬렉션을 비우므로 트랜잭션 안에서 실행한다.
        transactionTemplate.executeWithoutResult(status ->
                userRepository.findById(author.getId()).orElseThrow().withdraw("unusable"));

        mockMvc.perform(get("/api/users/" + author.getId())).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/users/" + author.getId() + "/reviews")).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/users/" + author.getId() + "/posts")).andExpect(status().isNotFound());
    }

    @Test
    void 내_정보_경로는_사용자_번호_경로와_섞이지_않는다() throws Exception {
        mockMvc.perform(get("/api/users/me")).andExpect(status().isUnauthorized());
        authorized(get("/api/users/me"), authorToken, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(author.getId()));
    }

    private long createReview(long itunesTrackId) throws Exception {
        return idOf(authorized(post("/api/reviews"), authorToken, """
                {"itunesTrackId":%d,"title":"Test Song","artist":"Test Artist","rating":4,"comment":"감상"}
                """.formatted(itunesTrackId)).andExpect(status().isCreated()));
    }

    private long createPost(String title) throws Exception {
        return idOf(authorized(post("/api/board"), authorToken, """
                {"title":"%s","content":"내용"}
                """.formatted(title)).andExpect(status().isCreated()));
    }

    private long idOf(ResultActions result) throws Exception {
        JsonNode body = objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
        return body.get("id").asLong();
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request, String token, String body) throws Exception {
        request.header("Authorization", "Bearer " + token);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }
}
