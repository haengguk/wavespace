package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class OnboardingApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    // 다른 테스트가 사용자 행을 일괄 삭제할 수 있도록 선호 장르 행을 남기지 않는다.
    @AfterEach
    void cleanUpGenres() {
        jdbcTemplate.update("DELETE FROM user_preferred_genres");
    }

    @Test
    void 새_사용자는_온보딩_미완료이고_선호_장르가_비어_있다() throws Exception {
        User user = saveUser();

        me(user)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.onboardingCompleted").value(false))
                .andExpect(jsonPath("$.preferredGenres", hasSize(0)));
    }

    @Test
    void 선호_장르를_통째로_교체하고_선택지_순서로_돌려준다() throws Exception {
        User user = saveUser();

        saveGenres(user, "[\"ROCK\",\"JPOP\",\"KPOP\",\"ROCK\"]")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.genres[0]").value("KPOP"))
                .andExpect(jsonPath("$.genres[1]").value("JPOP"))
                .andExpect(jsonPath("$.genres[2]").value("ROCK"))
                .andExpect(jsonPath("$.genres", hasSize(3)));
        saveGenres(user, "[\"JAZZ\"]").andExpect(status().isOk());

        me(user).andExpect(jsonPath("$.preferredGenres[0]").value("JAZZ"))
                .andExpect(jsonPath("$.preferredGenres", hasSize(1)));
        saveGenres(user, "[]").andExpect(status().isOk());
        me(user).andExpect(jsonPath("$.preferredGenres", hasSize(0)));
    }

    @Test
    void 알_수_없는_장르_코드와_null_목록은_400이고_기존_선택은_유지된다() throws Exception {
        User user = saveUser();
        saveGenres(user, "[\"POP\"]").andExpect(status().isOk());

        saveGenres(user, "[\"POP\",\"UNKNOWN\"]").andExpect(status().isBadRequest());
        saveGenres(user, "[null]").andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/users/me/genres")
                        .header(HttpHeaders.AUTHORIZATION, bearer(user))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());

        me(user).andExpect(jsonPath("$.preferredGenres[0]").value("POP"));
    }

    @Test
    void 온보딩_완료는_여러_번_호출해도_204이고_완료_시각을_유지한다() throws Exception {
        User user = saveUser();

        complete(user).andExpect(status().isNoContent());
        var firstCompletedAt = userRepository.findById(user.getId()).orElseThrow().getOnboardedAt();
        complete(user).andExpect(status().isNoContent());

        assertThat(firstCompletedAt).isNotNull();
        assertThat(userRepository.findById(user.getId()).orElseThrow().getOnboardedAt()).isEqualTo(firstCompletedAt);
        me(user).andExpect(jsonPath("$.onboardingCompleted").value(true));
    }

    @Test
    void 소개가_255자를_넘으면_400이다() throws Exception {
        User user = saveUser();

        mockMvc.perform(put("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, bearer(user))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bio\":\"" + "가".repeat(256) + "\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, bearer(user))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bio\":\"" + "가".repeat(255) + "\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void 선호_장르_목록은_정해진_순서로_공개된다() throws Exception {
        mockMvc.perform(get("/api/genres/preferred"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(12)))
                .andExpect(jsonPath("$[0].code").value("KPOP"))
                .andExpect(jsonPath("$[0].label").value("K-Pop"))
                .andExpect(jsonPath("$[1].code").value("JPOP"))
                .andExpect(jsonPath("$[1].label").value("J-Pop"))
                .andExpect(jsonPath("$[11].code").value("FOLK"))
                .andExpect(jsonPath("$[*].code", not(hasItem("BALLAD"))));
    }

    @Test
    void 선택지에서_뺀_발라드는_고를_수_없고_예전에_고른_값은_응답에서_빠진다() throws Exception {
        User user = saveUser();
        saveGenres(user, "[\"BALLAD\"]").andExpect(status().isBadRequest());

        jdbcTemplate.update("INSERT INTO user_preferred_genres (user_id, genre) VALUES (?, 'BALLAD'), (?, 'JAZZ')",
                user.getId(), user.getId());

        me(user).andExpect(status().isOk())
                .andExpect(jsonPath("$.preferredGenres", hasSize(1)))
                .andExpect(jsonPath("$.preferredGenres[0]").value("JAZZ"));
    }

    private ResultActions me(User user) throws Exception {
        return mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, bearer(user)));
    }

    private ResultActions saveGenres(User user, String genresJson) throws Exception {
        return mockMvc.perform(put("/api/users/me/genres")
                .header(HttpHeaders.AUTHORIZATION, bearer(user))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"genres\":" + genresJson + "}"));
    }

    private ResultActions complete(User user) throws Exception {
        return mockMvc.perform(post("/api/users/me/onboarding/complete")
                .header(HttpHeaders.AUTHORIZATION, bearer(user)));
    }

    private String bearer(User user) {
        return "Bearer " + jwtUtil.createJwtToken(user.getId());
    }

    private User saveUser() {
        return userRepository.save(new User("onboard-" + SEQUENCE.incrementAndGet(), "unused"));
    }
}
