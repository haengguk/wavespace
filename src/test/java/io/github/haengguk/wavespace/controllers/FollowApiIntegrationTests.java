package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.FollowService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class FollowApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private FollowService followService;
    @Autowired
    private FollowRepository followRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;

    private User me;
    private User target;
    private String myToken;

    @BeforeEach
    void setUp() {
        me = newUser("follow-me");
        target = newUser("follow-target");
        myToken = jwtUtil.createJwtToken(me.getId());
    }

    @Test
    void 팔로우를_두_번_보내도_결과가_같고_행은_하나다() throws Exception {
        authorized(put("/api/users/" + target.getId() + "/follow")).andExpect(status().isNoContent());
        authorized(put("/api/users/" + target.getId() + "/follow")).andExpect(status().isNoContent());

        assertThat(followRepository.existsByFollowerIdAndFolloweeId(me.getId(), target.getId())).isTrue();
        assertThat(count("follower_id = " + me.getId())).isEqualTo(1);
    }

    @Test
    void 언팔로우를_두_번_보내도_결과가_같다() throws Exception {
        authorized(put("/api/users/" + target.getId() + "/follow")).andExpect(status().isNoContent());

        authorized(delete("/api/users/" + target.getId() + "/follow")).andExpect(status().isNoContent());
        authorized(delete("/api/users/" + target.getId() + "/follow")).andExpect(status().isNoContent());

        assertThat(followRepository.existsByFollowerIdAndFolloweeId(me.getId(), target.getId())).isFalse();
    }

    @Test
    void 팔로우하지_않은_상태의_언팔로우도_성공한다() throws Exception {
        authorized(delete("/api/users/" + target.getId() + "/follow")).andExpect(status().isNoContent());
    }

    @Test
    void 자기_자신은_팔로우할_수_없다() throws Exception {
        authorized(put("/api/users/" + me.getId() + "/follow"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
        authorized(delete("/api/users/" + me.getId() + "/follow")).andExpect(status().isBadRequest());
    }

    @Test
    void 없는_사용자와_탈퇴한_사용자는_404이다() throws Exception {
        authorized(put("/api/users/" + Long.MAX_VALUE + "/follow")).andExpect(status().isNotFound());

        User leaver = newUser("follow-leaver");
        transactionTemplate.executeWithoutResult(status ->
                userRepository.findById(leaver.getId()).orElseThrow().withdraw("unusable"));

        authorized(put("/api/users/" + leaver.getId() + "/follow")).andExpect(status().isNotFound());
        authorized(delete("/api/users/" + leaver.getId() + "/follow")).andExpect(status().isNotFound());
        assertThat(followRepository.existsByFollowerIdAndFolloweeId(me.getId(), leaver.getId())).isFalse();
    }

    @Test
    void 비로그인은_팔로우할_수_없다() throws Exception {
        mockMvc.perform(put("/api/users/" + target.getId() + "/follow")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/users/" + target.getId() + "/follow")).andExpect(status().isUnauthorized());
    }

    @Test
    void 같은_팔로우가_동시에_들어와도_모두_성공하고_행은_하나다() throws Exception {
        int requestCount = 8;
        CountDownLatch ready = new CountDownLatch(requestCount);
        CountDownLatch start = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(requestCount);
        try {
            List<Callable<Void>> requests = new ArrayList<>();
            for (int index = 0; index < requestCount; index++) {
                requests.add(() -> {
                    ready.countDown();
                    start.await();
                    followService.follow(me.getId(), target.getId());
                    return null;
                });
            }
            List<Future<Void>> futures = new ArrayList<>();
            for (Callable<Void> request : requests) {
                futures.add(executor.submit(request));
            }
            ready.await(10, TimeUnit.SECONDS);
            start.countDown();
            for (Future<Void> future : futures) {
                future.get(30, TimeUnit.SECONDS);
            }
        } finally {
            executor.shutdownNow();
        }

        assertThat(count("follower_id = " + me.getId() + " AND followee_id = " + target.getId())).isEqualTo(1);
    }

    @Test
    void 자기_팔로우_행은_DB_제약으로도_거절된다() {
        assertThatCode(() -> jdbcTemplate.update(
                "INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, now())",
                me.getId(), me.getId())).hasMessageContaining("ck_follows_not_self");
    }

    @Test
    void 공개_프로필은_팔로워_팔로잉_수와_내_팔로우_여부를_담는다() throws Exception {
        User fan = newUser("follow-fan");
        followService.follow(me.getId(), target.getId());
        followService.follow(fan.getId(), target.getId());
        followService.follow(target.getId(), fan.getId());

        mockMvc.perform(get("/api/users/" + target.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.followerCount").value(2))
                .andExpect(jsonPath("$.followingCount").value(1))
                .andExpect(jsonPath("$.followedByMe").value(false));
        authorized(get("/api/users/" + target.getId()))
                .andExpect(jsonPath("$.followedByMe").value(true));
        authorized(get("/api/users/" + fan.getId()))
                .andExpect(jsonPath("$.followedByMe").value(false));
        authorized(get("/api/users/" + me.getId()))
                .andExpect(jsonPath("$.followedByMe").value(false))
                .andExpect(jsonPath("$.followingCount").value(1));
    }

    @Test
    void 팔로워와_팔로잉_목록은_최근_팔로우순이고_내_팔로우_여부를_담는다() throws Exception {
        User first = newUser("follow-first");
        User second = newUser("follow-second");
        followService.follow(first.getId(), target.getId());
        followService.follow(second.getId(), target.getId());
        followService.follow(me.getId(), first.getId());

        mockMvc.perform(get("/api/users/" + target.getId() + "/followers"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].id").value(second.getId()))
                .andExpect(jsonPath("$.content[0].followedByMe").value(false))
                .andExpect(jsonPath("$.content[1].id").value(first.getId()))
                .andExpect(jsonPath("$.content[0].password").doesNotExist());
        authorized(get("/api/users/" + target.getId() + "/followers"))
                .andExpect(jsonPath("$.content[0].followedByMe").value(false))
                .andExpect(jsonPath("$.content[1].followedByMe").value(true));
        authorized(get("/api/users/" + first.getId() + "/following"))
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].id").value(target.getId()));
    }

    @Test
    void 목록_크기는_상한을_넘지_않고_없는_사용자는_404이다() throws Exception {
        mockMvc.perform(get("/api/users/" + target.getId() + "/followers").param("size", "1000"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(FollowService.MAX_PAGE_SIZE));
        mockMvc.perform(get("/api/users/" + target.getId() + "/followers").param("page", "-3").param("size", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.number").value(0))
                .andExpect(jsonPath("$.size").value(FollowService.DEFAULT_PAGE_SIZE));
        mockMvc.perform(get("/api/users/" + Long.MAX_VALUE + "/followers")).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/users/" + Long.MAX_VALUE + "/following")).andExpect(status().isNotFound());
    }

    private int count(String where) {
        return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM follows WHERE " + where, Integer.class);
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, "Bearer " + myToken));
    }
}
