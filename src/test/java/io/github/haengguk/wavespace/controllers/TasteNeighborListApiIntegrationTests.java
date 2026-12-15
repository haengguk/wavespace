package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static io.github.haengguk.wavespace.support.AuthTestClient.IP_HEADER;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 회원 찾기의 취향 순 정렬·행의 퍼센트와 추천 사용자의 이웃 우선 순서를 실제 PostgreSQL에서 확인.
// 이웃 줄은 새벽 계산 대신 직접 넣음
@PostgreSqlIntegrationTest
class TasteNeighborListApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 493);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbc;

    private final List<Long> userIds = new ArrayList<>();

    @AfterEach
    void tearDown() {
        for (Long userId : userIds) {
            jdbc.update("DELETE FROM taste_neighbors WHERE user_id = ? OR neighbor_id = ?", userId, userId);
            jdbc.update("DELETE FROM follows WHERE follower_id = ? OR followee_id = ?", userId, userId);
        }
        for (Long userId : userIds) {
            jdbc.update("DELETE FROM users WHERE id = ?", userId);
        }
    }

    @Test
    void 취향이_비슷한_순은_비로그인이면_400이다() throws Exception {
        perform(get("/api/users").param("sort", "taste"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.message").value("취향이 비슷한 순은 로그인한 회원만 볼 수 있습니다."));
    }

    @Test
    void 취향이_비슷한_순은_내_이웃만_순위_점수_순으로_주고_탈퇴한_이웃은_뺀다() throws Exception {
        String token = token();
        User viewer = user(token + "v");
        User close = user(token + "a");
        User closer = user(token + "b");
        User gone = user(token + "c");
        User stranger = user(token + "d");
        neighbor(viewer, close, 80, "49.23");
        neighbor(viewer, closer, 70, "60.00");
        neighbor(viewer, gone, 95, "90.00");
        jdbc.update("UPDATE users SET deleted_at = LOCALTIMESTAMP WHERE id = ?", gone.getId());
        // 다른 사람의 이웃 줄은 섞이지 않음
        neighbor(stranger, close, 100, "99.00");

        perform(get("/api/users").param("sort", "taste"), viewer)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(contains(id(closer), id(close))))
                .andExpect(jsonPath("$.items[*].matchPercent").value(contains(70, 80)))
                .andExpect(jsonPath("$.items[0].recentReviewCount").value(nullValue()))
                .andExpect(jsonPath("$.totalElements").value(2));
        // 검색어가 있으면 이웃 가운데 이름이 맞는 회원만
        perform(get("/api/users").param("sort", "taste").param("q", token + "a"), viewer)
                .andExpect(jsonPath("$.items[*].id").value(contains(id(close))))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void 이웃이_없으면_취향이_비슷한_순은_빈_목록이다() throws Exception {
        User lonely = user(token() + "v");

        perform(get("/api/users").param("sort", "taste"), lonely)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void 다른_정렬과_검색에서도_내_이웃인_회원의_행에만_퍼센트가_있다() throws Exception {
        String token = token();
        User viewer = user(token + "v");
        User close = user(token + "a");
        User plain = user(token + "b");
        neighbor(viewer, close, 80, "49.23");

        perform(get("/api/users").param("sort", "new").param("q", token), viewer)
                .andExpect(jsonPath("$.items[*].id").value(contains(id(plain), id(close), id(viewer))))
                .andExpect(jsonPath("$.items[*].matchPercent").value(contains(nullValue(), equalTo(80), nullValue())));
        perform(get("/api/users/search").param("q", token).param("size", "10"), viewer)
                .andExpect(jsonPath("$[?(@.id == " + id(close) + ")].matchPercent").value(80))
                .andExpect(jsonPath("$[?(@.id == " + id(plain) + ")].matchPercent").value(contains(nullValue())));
        // 비로그인에게는 누구의 이웃인지 알 수 없으므로 모두 비어 있음
        perform(get("/api/users").param("sort", "new").param("q", token))
                .andExpect(jsonPath("$.items[*].matchPercent").value(everyItem(nullValue())));
    }

    @Test
    void 추천_사용자는_기준을_넘는_취향_이웃을_가까운_순으로_맨_앞에_두고_팔로우한_이웃과_먼_이웃은_앞세우지_않는다()
            throws Exception {
        String token = token();
        User viewer = user(token + "v");
        User close = user(token + "a");
        User closer = user(token + "b");
        User followed = user(token + "c");
        User far = user(token + "d");
        neighbor(viewer, close, 80, "49.23");
        neighbor(viewer, closer, 70, "60.00");
        neighbor(viewer, followed, 90, "70.00");
        neighbor(viewer, far, 30, "25.00");
        jdbc.update("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)",
                viewer.getId(), followed.getId());

        JsonNode suggestions = json(perform(get("/api/users/me/follow-suggestions").param("size", "50"), viewer));

        assertThat(suggestions.get(0).get("id").asLong()).isEqualTo(closer.getId());
        assertThat(suggestions.get(0).get("matchPercent").asInt()).isEqualTo(70);
        assertThat(suggestions.get(1).get("id").asLong()).isEqualTo(close.getId());
        assertThat(suggestions.get(1).get("matchPercent").asInt()).isEqualTo(80);
        List<Long> rest = new ArrayList<>();
        for (int index = 2; index < suggestions.size(); index++) {
            assertThat(suggestions.get(index).get("matchPercent").isNull()).isTrue();
            rest.add(suggestions.get(index).get("id").asLong());
        }
        assertThat(rest).doesNotContain(followed.getId(), close.getId(), closer.getId());

        // 자리가 모자라면 이웃만으로 채움
        JsonNode one = json(perform(get("/api/users/me/follow-suggestions").param("size", "1"), viewer));
        assertThat(one).hasSize(1);
        assertThat(one.get(0).get("id").asLong()).isEqualTo(closer.getId());
    }

    @Test
    void 추천_사용자와_회원_목록은_같은_회원의_취향_일치를_같은_값으로_준다() throws Exception {
        String token = token();
        User viewer = user(token + "v");
        User close = user(token + "a");
        neighbor(viewer, close, 83, "52.00");
        // 반대 방향 줄의 값은 보는 사람이 달라 섞이지 않아야 함
        neighbor(close, viewer, 61, "30.00");

        JsonNode suggestion = json(perform(get("/api/users/me/follow-suggestions").param("size", "1"), viewer)).get(0);
        JsonNode member = json(perform(get("/api/users").param("sort", "new").param("q", token + "a"), viewer))
                .get("items").get(0);

        assertThat(suggestion.get("id").asLong()).isEqualTo(close.getId());
        assertThat(member.get("id").asLong()).isEqualTo(close.getId());
        assertThat(suggestion.get("matchPercent").asInt()).isEqualTo(83);
        assertThat(member.get("matchPercent").asInt()).isEqualTo(83);
    }

    @Test
    void 이웃이_없으면_추천_사용자는_기존_순서_그대로다() throws Exception {
        User viewer = user(token() + "v");

        JsonNode suggestions = json(perform(get("/api/users/me/follow-suggestions").param("size", "10"), viewer));

        List<Long> expected = userRepository.findSuggestedUserIds(viewer.getId(), List.of(""),
                LocalDateTime.now().minusDays(30), 10);
        List<Long> actual = new ArrayList<>();
        suggestions.forEach(suggestion -> {
            actual.add(suggestion.get("id").asLong());
            assertThat(suggestion.get("matchPercent").isNull()).isTrue();
        });
        assertThat(actual).isEqualTo(expected);
    }

    // 보는 사람 기준 한 줄만 넣음. 반대쪽 줄은 이 테스트의 조회에 쓰이지 않음
    private void neighbor(User from, User to, int percent, String rankScore) {
        jdbc.update("""
                INSERT INTO taste_neighbors (user_id, neighbor_id, overlap_count, gap_half, match_percent, rank_score,
                                             calculated_at)
                VALUES (?, ?, 8, 1.00, ?, ?, LOCALTIMESTAMP)
                """, from.getId(), to.getId(), percent, new BigDecimal(rankScore));
    }

    private ResultActions perform(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.header(IP_HEADER, uniqueIp()));
    }

    private ResultActions perform(MockHttpServletRequestBuilder request, User viewer) throws Exception {
        return perform(request.header("Authorization", "Bearer " + jwtUtil.createJwtToken(viewer.getId())));
    }

    private JsonNode json(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString());
    }

    private User user(String username) {
        User user = userRepository.save(new User(username, "encoded"));
        userIds.add(user.getId());
        return user;
    }

    private static int id(User user) {
        return user.getId().intValue();
    }

    // 소문자와 숫자로만 된 고유 조각. 뒤에 한 글자를 붙여도 아이디 규칙(20자)보다 짧게
    private static String token() {
        return "t" + Long.toString(SEQUENCE.incrementAndGet(), 36);
    }
}
