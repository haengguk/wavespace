package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class BoardNoticeApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private UserRepository userRepository;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private String adminToken;
    private String memberToken;

    // 공지 개수에 상한이 있어 다른 테스트와 앞뒤로 남은 공지 정리
    @BeforeEach
    void setUp() {
        clearNotices();
        adminToken = adminToken();
        memberToken = jwtUtil.createJwtToken(newUser("nmember").getId());
    }

    @AfterEach
    void clearNotices() {
        jdbcTemplate.update("UPDATE posts SET notice_at = NULL WHERE notice_at IS NOT NULL");
    }

    @Test
    void 관리자가_공지로_쓴_글은_공지_줄에_최근_순으로_보이고_피드에서만_빠진다() throws Exception {
        long plain = createPost(memberToken, "보통 글", false);
        long first = createPost(adminToken, "첫 공지", true);
        long second = createPost(adminToken, "둘째 공지", true);

        assertThat(noticeIds()).containsExactly(second, first);
        mockMvc.perform(get("/api/board/notices"))
                .andExpect(jsonPath("$[0].title").value("둘째 공지"))
                .andExpect(jsonPath("$[0].commentCount").value(0))
                .andExpect(jsonPath("$[0].createdAt").isNotEmpty())
                .andExpect(jsonPath("$[0].content").doesNotExist());

        assertThat(boardIds(true)).contains(plain).doesNotContain(first, second);
        // 홈의 최근 글은 공지까지 함께 받음
        assertThat(boardIds(false)).contains(plain, first, second);
        mockMvc.perform(get("/api/board/" + first)).andExpect(jsonPath("$.notice").value(true));
        mockMvc.perform(get("/api/board/" + plain)).andExpect(jsonPath("$.notice").value(false));
    }

    @Test
    void 일반_회원이_공지로_쓰면_403이고_글도_남지_않는다() throws Exception {
        String title = "몰래 공지 " + SEQUENCE.incrementAndGet();

        mockMvc.perform(withToken(post("/api/board"), memberToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("title", title, "content", "본문", "notice", true, "itunesTrackId", 1L))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        assertThat(jdbcTemplate.queryForObject("SELECT COUNT(*) FROM posts WHERE title = ?", Integer.class, title)).isZero();
        verifyNoInteractions(musicSearchService);
    }

    @Test
    void 관리자는_이미_쓴_글을_공지로_올리고_내린다() throws Exception {
        long postId = createPost(adminToken, "나중에 공지", false);

        changeNotice(put(noticePath(postId)), adminToken).andExpect(status().isNoContent());
        assertThat(noticeIds()).containsExactly(postId);
        assertThat(boardIds(true)).doesNotContain(postId);

        changeNotice(delete(noticePath(postId)), adminToken).andExpect(status().isNoContent());
        assertThat(noticeIds()).isEmpty();
        assertThat(boardIds(true)).contains(postId);
    }

    @Test
    void 공지를_고쳐도_공지로_남는다() throws Exception {
        long postId = createPost(adminToken, "고칠 공지", true);

        mockMvc.perform(withToken(put("/api/board/" + postId), adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"고친 공지\",\"content\":\"본문\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.notice").value(true));

        mockMvc.perform(get("/api/board/notices")).andExpect(jsonPath("$[0].title").value("고친 공지"));
    }

    @Test
    void 남의_글은_관리자도_공지로_올릴_수_없고_없는_글은_404이다() throws Exception {
        long memberPost = createPost(memberToken, "회원 글", false);
        long otherAdminPost = createPost(adminToken(), "다른 관리자 글", false);

        changeNotice(put(noticePath(memberPost)), adminToken)
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("직접 쓴 글만 공지로 올리거나 내릴 수 있습니다."));
        changeNotice(put(noticePath(otherAdminPost)), adminToken).andExpect(status().isForbidden());
        changeNotice(put(noticePath(memberPost)), memberToken).andExpect(status().isForbidden());
        changeNotice(put(noticePath(Long.MAX_VALUE)), adminToken).andExpect(status().isNotFound());
        assertThat(noticeIds()).isEmpty();
    }

    @Test
    void 공지가_다_차면_더_올릴_수_없고_내리거나_지우면_다시_올릴_수_있다() throws Exception {
        List<Long> notices = new ArrayList<>();
        for (int index = 0; index < Post.MAX_NOTICES; index++) {
            notices.add(createPost(adminToken, "공지 " + index, true));
        }
        long waiting = createPost(adminToken, "기다리는 글", false);

        changeNotice(put(noticePath(waiting)), adminToken)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("최대 3개")));
        mockMvc.perform(withToken(post("/api/board"), adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"넘친 공지\",\"content\":\"본문\",\"notice\":true}"))
                .andExpect(status().isBadRequest());
        // 이미 공지인 글을 다시 올리는 요청은 순서도 바꾸지 않고 통과
        changeNotice(put(noticePath(notices.get(0))), adminToken).andExpect(status().isNoContent());
        assertThat(noticeIds()).containsExactly(notices.get(2), notices.get(1), notices.get(0));

        mockMvc.perform(withToken(delete("/api/board/" + notices.get(1)), adminToken)).andExpect(status().isNoContent());
        changeNotice(put(noticePath(waiting)), adminToken).andExpect(status().isNoContent());
        assertThat(noticeIds()).containsExactly(waiting, notices.get(2), notices.get(0));
    }

    private String noticePath(long postId) {
        return "/api/admin/posts/" + postId + "/notice";
    }

    private ResultActions changeNotice(MockHttpServletRequestBuilder request, String token) throws Exception {
        return mockMvc.perform(withToken(request, token));
    }

    private long createPost(String token, String title, boolean notice) throws Exception {
        String body = mockMvc.perform(withToken(post("/api/board"), token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                Map.of("title", title, "content", "본문", "notice", notice))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.notice").value(notice))
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("id").asLong();
    }

    private List<Long> noticeIds() throws Exception {
        return ids(get("/api/board/notices"), "");
    }

    private List<Long> boardIds(boolean excludeNotices) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/board").param("size", "20").param("sort", "id,desc");
        return ids(excludeNotices ? request.param("excludeNotices", "true") : request, "/content");
    }

    private List<Long> ids(MockHttpServletRequestBuilder request, String pointer) throws Exception {
        String body = mockMvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        List<Long> ids = new ArrayList<>();
        for (JsonNode item : objectMapper.readTree(body).at(pointer)) {
            ids.add(item.get("id").asLong());
        }
        return ids;
    }

    private String adminToken() {
        User admin = newUser("nadmin");
        jdbcTemplate.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin.getId());
        return jwtUtil.createJwtToken(admin.getId());
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private MockHttpServletRequestBuilder withToken(MockHttpServletRequestBuilder request, String token) {
        return request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }
}
