package io.github.haengguk.wavespace.controllers;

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

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class RatingOnlyReviewListApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ReviewRepository reviewRepository;

    @Test
    void 전체_리뷰_목록은_코멘트가_없거나_공백인_리뷰를_제외한다() throws Exception {
        Review commented = saveReview("좋아요");
        Review noComment = saveReview(null);
        Review blank = saveReview("   ");
        Review empty = saveReview("");

        mockMvc.perform(get("/api/reviews?size=100&sort=id,desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].id", hasItem(commented.getId().intValue())))
                .andExpect(jsonPath("$.content[*].id", not(hasItem(noComment.getId().intValue()))))
                .andExpect(jsonPath("$.content[*].id", not(hasItem(blank.getId().intValue()))))
                .andExpect(jsonPath("$.content[*].id", not(hasItem(empty.getId().intValue()))));
    }

    @Test
    void 곡_상세와_프로필_리뷰_목록에는_별점만_있는_리뷰도_나온다() throws Exception {
        Review noComment = saveReview(null);
        Long songId = noComment.getSong().getId();
        Long userId = noComment.getUser().getId();

        mockMvc.perform(get("/api/songs/" + songId + "/reviews"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(noComment.getId().intValue()));
        mockMvc.perform(get("/api/reviews?songId=" + songId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(noComment.getId().intValue()));
        String body = mockMvc.perform(get("/api/users/" + userId + "/reviews"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        List<Long> ids = new ArrayList<>();
        for (JsonNode node : objectMapper.readTree(body).get("content")) {
            ids.add(node.get("id").asLong());
        }
        assertThat(ids).containsExactly(noComment.getId());
    }

    @Test
    void 코멘트가_없는_리뷰도_곡_통계에는_포함된다() {
        Review noComment = saveReview(null);

        Song song = songRepository.findById(noComment.getSong().getId()).orElseThrow();

        assertThat(reviewRepository.findStatsBySongIds(List.of(song.getId())).reviewCount()).isEqualTo(1);
    }

    private Review saveReview(String comment) {
        long sequence = SEQUENCE.incrementAndGet();
        User user = userRepository.save(new User("rating-only-" + sequence, "unused"));
        Song song = new Song();
        song.setItunesTrackId(sequence);
        song.setTitle("곡 " + sequence);
        song.setArtist("가수");
        song = songRepository.save(song);

        Review review = new Review();
        review.setUser(user);
        review.setSong(song);
        review.setRating(BigDecimal.valueOf(4));
        review.setComment(comment);
        return reviewRepository.save(review);
    }
}
