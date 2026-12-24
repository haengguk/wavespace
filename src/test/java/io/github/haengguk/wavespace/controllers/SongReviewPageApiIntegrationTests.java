package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.SongVersionFixture;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class SongReviewPageApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());
    private static final LocalDateTime SAME_TIME = LocalDateTime.of(2026, 12, 1, 10, 0);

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
    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void 기본_페이지는_20개이고_다음_페이지가_있으면_last가_false이다() throws Exception {
        Song song = saveSong();
        List<Long> ids = saveReviews(song, 21, 0);

        mockMvc.perform(get("/api/reviews").param("songId", song.getId().toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(20)))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.last").value(false));
        mockMvc.perform(get("/api/reviews").param("songId", song.getId().toString()).param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].id").value(ids.stream().min(Comparator.naturalOrder()).orElseThrow()))
                .andExpect(jsonPath("$.last").value(true));
    }

    @Test
    void 요청_크기는_50개로_제한하고_1보다_작으면_기본값이다() throws Exception {
        Song song = saveSong();
        saveReviews(song, 1, 0);

        mockMvc.perform(get("/api/reviews").param("songId", song.getId().toString()).param("size", "500"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(50))
                .andExpect(jsonPath("$.last").value(true));
        mockMvc.perform(get("/api/reviews").param("songId", song.getId().toString()).param("size", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(20));
    }

    @Test
    void 정렬_값이_같아도_페이지를_넘기며_모든_리뷰가_한_번씩_id_역순으로_나온다() throws Exception {
        Song song = saveSong();
        // 작성 시각과 좋아요 수를 모두 같게 해 보조 정렬 키(id)만으로 순서가 정해지게 함
        List<Long> ids = saveReviews(song, 5, 3);
        List<Long> expected = ids.stream().sorted(Comparator.reverseOrder()).toList();

        assertThat(collectAllPages(song, "likes", 2)).isEqualTo(expected);
        assertThat(collectAllPages(song, "latest", 2)).isEqualTo(expected);
    }

    @Test
    void 같은_곡의_두_판에_달린_리뷰를_섞어도_페이지를_넘기며_한_번씩_나온다() throws Exception {
        Song korean = saveSong();
        Song american = saveSong();
        List<Long> ids = new ArrayList<>();
        for (int round = 0; round < 3; round++) {
            ids.addAll(saveReviews(korean, 1, 0));
            ids.addAll(saveReviews(american, 1, 0));
        }
        List<Long> lowRated = saveReviews(american, 1, 0, "2");
        SongVersionFixture.group(jdbc, korean, american);
        List<Long> fourStars = ids.stream().sorted(Comparator.reverseOrder()).toList();
        List<Long> all = new ArrayList<>(lowRated);
        all.addAll(fourStars);

        for (Song version : List.of(korean, american)) {
            assertThat(collectAllPages(version, "latest", 2)).isEqualTo(all);
            assertThat(collectAllPages(version, "likes", 4)).isEqualTo(all);
            assertThat(collectAllPages(version, "latest", "4", 2)).isEqualTo(fourStars);
        }
    }

    @Test
    void 인기순은_좋아요가_많은_리뷰부터이고_삭제한_리뷰는_빠진다() throws Exception {
        Song song = saveSong();
        List<Long> ids = saveReviews(song, 3, 0);
        Review popular = reviewRepository.findById(ids.get(0)).orElseThrow();
        popular.increaseLikeCount();
        popular.increaseLikeCount();
        reviewRepository.save(popular);
        Review deleted = reviewRepository.findById(ids.get(1)).orElseThrow();
        deleted.markDeleted();
        reviewRepository.save(deleted);

        assertThat(collectAllPages(song, "likes", 20)).containsExactly(ids.get(0), ids.get(2));
    }

    @Test
    void 별점을_주면_그_별점_리뷰만_같은_정렬로_페이지를_넘기며_한_번씩_나온다() throws Exception {
        Song song = saveSong();
        List<Long> fourStars = saveReviews(song, 4, 0, "4");
        List<Long> halfStars = saveReviews(song, 2, 0, "3.5");
        saveReviews(song, 3, 0, "5");
        Review popular = reviewRepository.findById(fourStars.get(1)).orElseThrow();
        popular.increaseLikeCount();
        reviewRepository.save(popular);
        Review deleted = reviewRepository.findById(fourStars.get(0)).orElseThrow();
        deleted.markDeleted();
        reviewRepository.save(deleted);

        assertThat(collectAllPages(song, "latest", "4", 1))
                .containsExactly(fourStars.get(3), fourStars.get(2), fourStars.get(1));
        // 4.0처럼 소수 자리가 있어도 같은 별점
        assertThat(collectAllPages(song, "likes", "4.0", 2))
                .containsExactly(fourStars.get(1), fourStars.get(3), fourStars.get(2));
        assertThat(collectAllPages(song, "latest", "3.5", 20))
                .containsExactly(halfStars.get(1), halfStars.get(0));
    }

    @Test
    void 그_별점_리뷰가_없으면_빈_목록이고_마지막_페이지이다() throws Exception {
        Song song = saveSong();
        saveReviews(song, 2, 0, "4");

        mockMvc.perform(get("/api/reviews").param("songId", song.getId().toString()).param("rating", "0.5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(0)))
                .andExpect(jsonPath("$.last").value(true));
    }

    @Test
    void 별점이_범위_밖이거나_반_단위가_아니거나_숫자가_아니면_400이다() throws Exception {
        Song song = saveSong();
        for (String invalid : List.of("0", "5.5", "3.3", "-1")) {
            mockMvc.perform(get("/api/reviews").param("songId", song.getId().toString()).param("rating", invalid))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                    .andExpect(jsonPath("$.message").value("별점은 0.5점 단위로 0.5~5.0 사이여야 합니다."));
        }
        mockMvc.perform(get("/api/reviews").param("songId", song.getId().toString()).param("rating", "four"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("입력값을 확인해주세요."));
    }

    private List<Long> collectAllPages(Song song, String sort, int size) throws Exception {
        return collectAllPages(song, sort, null, size);
    }

    private List<Long> collectAllPages(Song song, String sort, String rating, int size) throws Exception {
        List<Long> ids = new ArrayList<>();
        for (int page = 0; page < 20; page++) {
            MockHttpServletRequestBuilder request = get("/api/reviews")
                    .param("songId", song.getId().toString())
                    .param("sort", sort)
                    .param("page", String.valueOf(page))
                    .param("size", String.valueOf(size));
            if (rating != null) {
                request.param("rating", rating);
            }
            String body = mockMvc.perform(request)
                    .andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            JsonNode json = objectMapper.readTree(body);
            for (JsonNode review : json.get("content")) {
                ids.add(review.get("id").asLong());
            }
            if (json.get("last").asBoolean()) {
                return ids;
            }
        }
        throw new IllegalStateException("마지막 페이지에 도달하지 못했습니다.");
    }

    private Song saveSong() {
        long sequence = SEQUENCE.incrementAndGet();
        Song song = new Song();
        song.setItunesTrackId(sequence);
        song.setTitle("곡 " + sequence);
        song.setArtist("가수");
        return songRepository.save(song);
    }

    private List<Long> saveReviews(Song song, int count, int likeCount) {
        return saveReviews(song, count, likeCount, "4");
    }

    private List<Long> saveReviews(Song song, int count, int likeCount, String rating) {
        List<Long> ids = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            User user = userRepository.save(new User("song-review-page-" + SEQUENCE.incrementAndGet(), "unused"));
            Review review = new Review();
            review.setUser(user);
            review.setSong(song);
            review.setRating(new BigDecimal(rating));
            review.setComment("리뷰 " + index);
            review.setCreatedAt(SAME_TIME);
            for (int like = 0; like < likeCount; like++) {
                review.increaseLikeCount();
            }
            ids.add(reviewRepository.save(review).getId());
        }
        return ids;
    }
}
