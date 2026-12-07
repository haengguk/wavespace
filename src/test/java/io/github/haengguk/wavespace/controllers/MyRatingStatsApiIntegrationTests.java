package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.util.concurrent.atomic.AtomicLong;

import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class MyRatingStatsApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ReviewRepository reviewRepository;

    @Test
    void 평가가_없으면_개수와_평균이_0이고_분포는_반점부터_5점까지_10칸을_0으로_채운다() throws Exception {
        User user = saveUser();

        stats(user)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(0))
                .andExpect(jsonPath("$.average").value(0.0))
                .andExpect(jsonPath("$.distribution", hasSize(10)))
                .andExpect(jsonPath("$.distribution[0].rating").value(0.5))
                .andExpect(jsonPath("$.distribution[9].rating").value(5.0))
                .andExpect(jsonPath("$.distribution[*].count", everyItem(is(0))));
    }

    @Test
    void 내_리뷰만_모아_평균은_소수_첫째_자리로_반올림하고_삭제한_리뷰는_뺀다() throws Exception {
        User user = saveUser();
        User other = saveUser();
        saveReview(user, "5", false);
        saveReview(user, "4.5", false);
        saveReview(user, "4.5", false);
        saveReview(user, "1", true);
        saveReview(other, "2", false);

        stats(user)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(3))
                .andExpect(jsonPath("$.average").value(4.7))
                .andExpect(jsonPath("$.distribution[0].count").value(0))
                .andExpect(jsonPath("$.distribution[7].count").value(0))
                .andExpect(jsonPath("$.distribution[8].rating").value(4.5))
                .andExpect(jsonPath("$.distribution[8].count").value(2))
                .andExpect(jsonPath("$.distribution[9].count").value(1));
    }

    @Test
    void 곡_앨범_아티스트_리뷰를_모두_집계한다() throws Exception {
        User user = saveUser();
        saveReview(user, "4", false);

        long sequence = SEQUENCE.incrementAndGet();
        Album album = new Album();
        album.setItunesCollectionId(sequence);
        album.setTitle("앨범 " + sequence);
        album.setArtist("가수");
        Review albumReview = new Review();
        albumReview.setUser(user);
        albumReview.setAlbum(albumRepository.save(album));
        albumReview.setRating(new BigDecimal("5"));
        reviewRepository.save(albumReview);

        Review artistReview = new Review();
        artistReview.setUser(user);
        artistReview.setArtist(artistRepository.save(new Artist(SEQUENCE.incrementAndGet(), "가수 " + sequence)));
        artistReview.setRating(new BigDecimal("3"));
        reviewRepository.save(artistReview);

        stats(user)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(3))
                .andExpect(jsonPath("$.average").value(4.0))
                .andExpect(jsonPath("$.distribution[5].count").value(1))
                .andExpect(jsonPath("$.distribution[7].count").value(1))
                .andExpect(jsonPath("$.distribution[9].count").value(1));
    }

    @Test
    void 비로그인은_401이다() throws Exception {
        mockMvc.perform(get("/api/users/me/rating-stats"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 공개_통계는_로그인_없이_해당_사용자의_평가만_집계한다() throws Exception {
        User user = saveUser();
        User other = saveUser();
        saveReview(user, "5", false);
        saveReview(user, "3.5", false);
        saveReview(other, "1", false);

        mockMvc.perform(get("/api/users/" + user.getId() + "/rating-stats"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(2))
                .andExpect(jsonPath("$.average").value(4.3))
                .andExpect(jsonPath("$.distribution[6].rating").value(3.5))
                .andExpect(jsonPath("$.distribution[6].count").value(1))
                .andExpect(jsonPath("$.distribution[9].count").value(1));
    }

    @Test
    void 공개_통계는_없는_사용자에게_공개_프로필과_같은_404를_돌려준다() throws Exception {
        mockMvc.perform(get("/api/users/" + Long.MAX_VALUE + "/rating-stats"))
                .andExpect(status().isNotFound());
    }

    private ResultActions stats(User user) throws Exception {
        return mockMvc.perform(get("/api/users/me/rating-stats")
                .header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId())));
    }

    private User saveUser() {
        return userRepository.save(new User("rating-stats-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private void saveReview(User user, String rating, boolean deleted) {
        long sequence = SEQUENCE.incrementAndGet();
        Song song = new Song();
        song.setItunesTrackId(sequence);
        song.setTitle("곡 " + sequence);
        song.setArtist("가수");
        Review review = new Review();
        review.setUser(user);
        review.setSong(songRepository.save(song));
        review.setRating(new BigDecimal(rating));
        if (deleted) {
            review.markDeleted();
        }
        reviewRepository.save(review);
    }
}
