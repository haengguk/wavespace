package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.Pageable;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 비로그인으로 열린 목록의 sort. 회원의 숨은 값(비밀번호 해시·이메일·권한)으로 줄 세워 유추하는 일 방지
@PostgreSqlIntegrationTest
class PublicListSortApiIntegrationTests {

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
    private JdbcTemplate jdbcTemplate;
    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    @MockitoBean
    private MusicSearchService musicSearchService;

    // 매핑 주소 → 실제로 부를 주소
    private final Map<String, String> lists = new LinkedHashMap<>();
    private long olderPostId;
    private long newerPostId;

    // 같은 목록에 비밀번호·이메일 순서가 다른 두 사람의 글을 하나씩. 정렬이 먹히면 오름·내림 중 하나는 기본 순서와 달라짐
    @BeforeEach
    void setUp() throws Exception {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        User first = newUser("a");
        User second = newUser("z");
        long trackId = SEQUENCE.incrementAndGet();

        olderPostId = create(first, "/api/board", "{\"title\":\"먼저 쓴 글\",\"content\":\"본문\"}");
        newerPostId = create(second, "/api/board", "{\"title\":\"나중 쓴 글\",\"content\":\"본문\"}");
        String review = "{\"itunesTrackId\":%d,\"rating\":4,\"comment\":\"감상\"}".formatted(trackId);
        long reviewId = create(first, "/api/reviews", review);
        create(second, "/api/reviews", review);
        long songId = readJson(get("/api/reviews/" + reviewId)).get("target").get("songId").asLong();
        long listId = create(first, "/api/lists", "{\"title\":\"리스트\"}");
        // 빈 리스트는 작성자에게만 보임
        postJson(first, "/api/lists/" + listId + "/items", "{\"type\":\"SONG\",\"itunesId\":%d}".formatted(trackId));

        String comment = "{\"comment\":\"댓글\"}";
        for (String url : List.of("/api/board/" + olderPostId, "/api/reviews/" + reviewId, "/api/lists/" + listId)) {
            create(first, url + "/comments", comment);
            create(second, url + "/comments", comment);
        }

        lists.put("/api/board", "/api/board");
        lists.put("/api/board/{postId}/comments", "/api/board/" + olderPostId + "/comments");
        lists.put("/api/reviews", "/api/reviews");
        lists.put("/api/reviews/{reviewId}/comments", "/api/reviews/" + reviewId + "/comments");
        lists.put("/api/lists/{listId}/comments", "/api/lists/" + listId + "/comments");
        lists.put("/api/songs", "/api/songs");
        lists.put("/api/songs/search", "/api/songs/search");
        lists.put("/api/songs/{id}/reviews", "/api/songs/" + songId + "/reviews");
        lists.put("/api/users/{userId}/posts", "/api/users/" + first.getId() + "/posts");
        lists.put("/api/users/{userId}/reviews", "/api/users/" + first.getId() + "/reviews");
    }

    // 같은 DB에서 리뷰·회원을 지우고 시작하는 다른 테스트가 외래 키에 막히지 않도록 정리
    @AfterEach
    void tearDown() {
        jdbcTemplate.update("DELETE FROM review_comments");
        jdbcTemplate.update("DELETE FROM activities WHERE list_id IS NOT NULL");
        jdbcTemplate.update("DELETE FROM list_comments");
        jdbcTemplate.update("DELETE FROM list_likes");
        jdbcTemplate.update("DELETE FROM list_items");
        jdbcTemplate.update("DELETE FROM lists");
    }

    @ParameterizedTest
    @ValueSource(strings = {"user.password,asc", "user.password,desc", "user.email,asc", "user.email,desc",
            "user.role,desc", "nothing,asc"})
    void 허용하지_않은_정렬은_무시하고_기본_순서로_준다(String sort) throws Exception {
        for (String url : lists.values()) {
            assertThat(ids(url, sort)).as(url).isNotEmpty().isEqualTo(ids(url));
        }
    }

    @Test
    void 화면이_쓰는_정렬은_그대로_동작한다() throws Exception {
        String likeUrl = "/api/board/" + olderPostId + "/like";
        mockMvc.perform(as(newUser("l"), post(likeUrl))).andExpect(status().isOk());

        assertThat(ids("/api/board", "createdAt,desc")).containsSubsequence(newerPostId, olderPostId);
        assertThat(ids("/api/board", "likeCount,desc", "createdAt,desc")).containsSubsequence(olderPostId, newerPostId);
        // 댓글은 기본이 오래된 순이라 뒤집히면 정렬이 적용된 것
        String comments = lists.get("/api/board/{postId}/comments");
        assertThat(ids(comments, "createdAt,desc")).hasSize(2).containsExactly(ids(comments).get(1), ids(comments).get(0));
        // 숫자 속성에 붙인 ignorecase는 방향만 남김
        assertThat(ids("/api/reviews", "likeCount,desc,ignorecase")).isNotEmpty();
    }

    // Pageable을 받는 API가 늘면 실패. 정렬을 제한하고 위 목록에 추가
    @Test
    void Pageable을_받는_목록은_모두_정렬을_제한한다() {
        Set<String> paths = handlerMapping.getHandlerMethods().entrySet().stream()
                .filter(entry -> Arrays.asList(entry.getValue().getMethod().getParameterTypes()).contains(Pageable.class))
                .flatMap(entry -> entry.getKey().getPatternValues().stream())
                .collect(Collectors.toSet());

        assertThat(lists.keySet()).containsExactlyInAnyOrderElementsOf(paths);
    }

    private User newUser(String prefix) {
        long number = SEQUENCE.incrementAndGet();
        User user = new User("sort-" + number, prefix + "-encoded-" + number);
        user.setEmail(prefix + number + "@example.com");
        return userRepository.save(user);
    }

    private List<Long> ids(String url, String... sorts) throws Exception {
        MockHttpServletRequestBuilder request = get(url).param("size", "50");
        if (sorts.length > 0) {
            request.param("sort", sorts);
        }
        List<Long> ids = new ArrayList<>();
        readJson(request).get("content").forEach(item -> ids.add(item.get("id").asLong()));
        return ids;
    }

    private long create(User user, String url, String body) throws Exception {
        return postJson(user, url, body).get("id").asLong();
    }

    private JsonNode postJson(User user, String url, String body) throws Exception {
        return objectMapper.readTree(mockMvc.perform(as(user, post(url)).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
    }

    private JsonNode readJson(MockHttpServletRequestBuilder request) throws Exception {
        return objectMapper.readTree(mockMvc.perform(request)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
    }

    private MockHttpServletRequestBuilder as(User user, MockHttpServletRequestBuilder request) {
        return request.header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId()));
    }
}
