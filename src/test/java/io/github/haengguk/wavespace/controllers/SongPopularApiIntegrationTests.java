package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class SongPopularApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());
    // 다른 테스트의 곡보다 항상 앞서도록 큰 리뷰 수를 쓴다.
    private static final long BASE_REVIEW_COUNT = 1_000_000L;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private JwtUtil jwtUtil;

    @Test
    void 고른_장르의_곡을_리뷰_수_평균_평점_순으로_돌려주고_장르_표기의_대소문자를_구분하지_않는다() throws Exception {
        Song third = saveSong("CLASSICAL", BASE_REVIEW_COUNT, 4.0);
        Song first = saveSong("Classical", BASE_REVIEW_COUNT + 10, 3.0);
        Song second = saveSong("클래식", BASE_REVIEW_COUNT + 10, 2.0);
        saveSong("Rock", BASE_REVIEW_COUNT + 100, 5.0);
        saveFiller(5);

        List<Long> ids = popularIds("genres=CLASSICAL&size=3");

        assertThat(ids).containsExactly(first.getId(), second.getId(), third.getId());
    }

    @Test
    void 여러_장르를_합쳐_거르고_첫_페이지가_모자라면_전체_인기_곡으로_중복_없이_채운다() throws Exception {
        Song jazz = saveSong("Jazz", BASE_REVIEW_COUNT + 50, 4.5);
        Song ballad = saveSong("발라드", BASE_REVIEW_COUNT + 40, 4.5);
        saveFiller(4);

        List<Long> ids = popularIds("genres=JAZZ,BALLAD&size=5");

        assertThat(ids).hasSize(5).doesNotHaveDuplicates();
        assertThat(ids.subList(0, 2)).containsExactly(jazz.getId(), ballad.getId());
    }

    @Test
    void 장르를_고르지_않으면_전체_인기_곡을_돌려준다() throws Exception {
        Song top = saveSong("Folk", BASE_REVIEW_COUNT + 1_000, 5.0);

        List<Long> ids = popularIds("size=3");

        assertThat(ids.get(0)).isEqualTo(top.getId());
    }

    @Test
    void 둘째_페이지부터는_채우지_않는다() throws Exception {
        String genre = "Soundtrack";
        saveSong(genre, BASE_REVIEW_COUNT, 3.0);
        saveFiller(3);

        mockMvc.perform(get("/api/songs/popular?genres=SOUNDTRACK&size=5&page=1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(0));
    }

    @Test
    void 알_수_없는_장르_코드는_400이고_크기는_50으로_제한된다() throws Exception {
        mockMvc.perform(get("/api/songs/popular?genres=UNKNOWN"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/songs/popular?size=500"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(lessThanOrEqualTo(50)));
    }

    // 다른 테스트가 만든 곡과 섞여도 흔들리지 않도록 순위 대신 포함 여부만 확인한다.
    @Test
    void excludeReviewed를_켜면_로그인_사용자가_평가한_곡을_뺀다() throws Exception {
        User user = saveUser();
        Song reviewed = saveSong("Folk", BASE_REVIEW_COUNT + 500, 5.0);
        Song other = saveSong("Folk", BASE_REVIEW_COUNT + 400, 4.0);
        saveReview(user, reviewed, false);

        assertThat(popularIds("size=50", user)).contains(reviewed.getId(), other.getId());
        assertThat(popularIds("size=50&excludeReviewed=false", user)).contains(reviewed.getId(), other.getId());
        assertThat(popularIds("size=50&excludeReviewed=true", user))
                .contains(other.getId()).doesNotContain(reviewed.getId());
    }

    @Test
    void 비로그인이면_excludeReviewed를_무시한다() throws Exception {
        User user = saveUser();
        Song reviewed = saveSong("Folk", BASE_REVIEW_COUNT + 500, 5.0);
        saveReview(user, reviewed, false);

        assertThat(popularIds("size=50&excludeReviewed=true", null)).contains(reviewed.getId());
    }

    @Test
    void 삭제한_리뷰의_곡은_다시_후보에_포함된다() throws Exception {
        User user = saveUser();
        Song song = saveSong("Folk", BASE_REVIEW_COUNT + 500, 5.0);
        saveReview(user, song, true);

        assertThat(popularIds("size=50&excludeReviewed=true", user)).contains(song.getId());
    }

    @Test
    void 장르를_골라도_평가한_곡은_빠지고_부족한_자리는_다른_곡으로_채운다() throws Exception {
        User user = saveUser();
        Song reviewed = saveSong("Singer/Songwriter", BASE_REVIEW_COUNT + 500, 5.0);
        saveReview(user, reviewed, false);
        saveFiller(4);

        List<Long> ids = popularIds("genres=FOLK&size=3&excludeReviewed=true", user);

        assertThat(ids).hasSize(3).doesNotHaveDuplicates().doesNotContain(reviewed.getId());
    }

    private List<Long> popularIds(String query) throws Exception {
        return popularIds(query, null);
    }

    private List<Long> popularIds(String query, User user) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/songs/popular?" + query);
        if (user != null) {
            request.header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId()));
        }
        String body = mockMvc.perform(request)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        List<Long> ids = new ArrayList<>();
        for (JsonNode node : objectMapper.readTree(body).get("content")) {
            ids.add(node.get("id").asLong());
        }
        return ids;
    }

    private List<Song> saveFiller(int count) {
        List<Song> songs = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            songs.add(saveSong("ZzFiller", BASE_REVIEW_COUNT - 1 - index, 1.0));
        }
        return songs;
    }

    private Song saveSong(String genre, long reviewCount, double averageRating) {
        long sequence = SEQUENCE.incrementAndGet();
        Song song = new Song();
        song.setItunesTrackId(sequence);
        song.setTitle("곡 " + sequence);
        song.setArtist("가수");
        song.setGenre(genre);
        song.applyReviewStats(reviewCount, averageRating);
        return songRepository.save(song);
    }

    private User saveUser() {
        return userRepository.save(new User("popular-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private void saveReview(User user, Song song, boolean deleted) {
        Review review = new Review();
        review.setUser(user);
        review.setSong(song);
        review.setRating(BigDecimal.valueOf(4));
        if (deleted) {
            review.markDeleted();
        }
        reviewRepository.save(review);
    }
}
