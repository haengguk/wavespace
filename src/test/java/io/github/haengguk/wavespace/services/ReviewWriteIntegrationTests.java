package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ReviewRequestDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.ReviewUpdateRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@PostgreSqlIntegrationTest
class ReviewWriteIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private ReviewService reviewService;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private UserRepository userRepository;

    private User author;

    @MockitoBean
    private MusicSearchService musicSearchService;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        author = userRepository.save(new User("review-writer-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    @Test
    void 리뷰_수정이_DB와_곡_통계에_반영된다() {
        ReviewResponseDto review = reviewService.addReview(reviewRequest(SEQUENCE.incrementAndGet(), 2), author.getId());

        ReviewUpdateRequestDto update = new ReviewUpdateRequestDto();
        update.setRating(BigDecimal.valueOf(5));
        update.setComment("다시 들으니 더 좋다");
        reviewService.updateReview(review.getId(), update, author.getId());

        Review reloaded = reviewRepository.findById(review.getId()).orElseThrow();
        assertThat(reloaded.getRating()).isEqualByComparingTo("5");
        assertThat(reloaded.getComment()).isEqualTo("다시 들으니 더 좋다");

        Song song = songRepository.findById(review.getSongId()).orElseThrow();
        assertThat(song.getAverageRating()).isEqualTo(5.0);
        assertThat(song.getReviewCount()).isEqualTo(1);
    }

    @Test
    void 리뷰_제목은_앞뒤_공백을_지우고_저장하며_비우면_제목_없음이_된다() {
        ReviewRequestDto request = reviewRequest(SEQUENCE.incrementAndGet(), 4);
        request.setHeadline("  밤에 듣기 좋은 곡  ");
        ReviewResponseDto review = reviewService.addReview(request, author.getId());

        assertThat(review.getHeadline()).isEqualTo("밤에 듣기 좋은 곡");
        assertThat(reviewRepository.findById(review.getId()).orElseThrow().getHeadline())
                .isEqualTo("밤에 듣기 좋은 곡");

        ReviewUpdateRequestDto update = new ReviewUpdateRequestDto();
        update.setRating(BigDecimal.valueOf(4));
        update.setHeadline("   ");
        update.setComment("첫 감상");
        reviewService.updateReview(review.getId(), update, author.getId());

        Review reloaded = reviewRepository.findById(review.getId()).orElseThrow();
        assertThat(reloaded.getHeadline()).isNull();
        assertThat(reloaded.getUpdatedAt()).isNotNull();
    }

    @Test
    void 제목까지_같은_값으로_다시_저장하면_수정됨_표시를_남기지_않는다() {
        ReviewRequestDto request = reviewRequest(SEQUENCE.incrementAndGet(), 3);
        request.setHeadline("다시 듣고 싶은 곡");
        ReviewResponseDto review = reviewService.addReview(request, author.getId());

        ReviewUpdateRequestDto update = new ReviewUpdateRequestDto();
        update.setRating(BigDecimal.valueOf(3));
        update.setHeadline(" 다시 듣고 싶은 곡 ");
        update.setComment("첫 감상");
        reviewService.updateReview(review.getId(), update, author.getId());

        assertThat(reviewRepository.findById(review.getId()).orElseThrow().getUpdatedAt()).isNull();
    }

    @Test
    void 리뷰를_삭제하면_삭제_표시만_남기고_곡_통계에서_빠진다() {
        ReviewResponseDto review = reviewService.addReview(reviewRequest(SEQUENCE.incrementAndGet(), 4), author.getId());

        reviewService.deleteReview(review.getId(), author.getId());

        Review stored = reviewRepository.findById(review.getId()).orElseThrow();
        assertThat(stored.getDeletedAt()).isNotNull();
        assertThat(reviewRepository.findByIdAndDeletedAtIsNull(review.getId())).isEmpty();
        Song song = songRepository.findById(review.getSongId()).orElseThrow();
        assertThat(song.getReviewCount()).isZero();
        assertThat(song.getAverageRating()).isZero();
    }

    @Test
    void 삭제한_리뷰가_있어도_같은_곡에_다시_리뷰를_쓸_수_있다() {
        long trackId = SEQUENCE.incrementAndGet();
        ReviewResponseDto first = reviewService.addReview(reviewRequest(trackId, 2), author.getId());
        reviewService.deleteReview(first.getId(), author.getId());

        ReviewResponseDto second = reviewService.addReview(reviewRequest(trackId, 5), author.getId());

        assertThat(second.getId()).isNotEqualTo(first.getId());
        Song song = songRepository.findById(second.getSongId()).orElseThrow();
        assertThat(song.getReviewCount()).isEqualTo(1);
        assertThat(song.getAverageRating()).isEqualTo(5.0);
    }

    @Test
    void 같은_곡에_리뷰를_두_번_쓰면_충돌로_거절한다() {
        long trackId = SEQUENCE.incrementAndGet();
        reviewService.addReview(reviewRequest(trackId, 3), author.getId());

        assertThatThrownBy(() -> reviewService.addReview(reviewRequest(trackId, 5), author.getId()))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.CONFLICT);
        assertThat(reviewRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(author.getId())).hasSize(1);
    }

    @Test
    void DB_유니크_인덱스가_살아_있는_중복_리뷰를_막는다() {
        ReviewResponseDto first = reviewService.addReview(reviewRequest(SEQUENCE.incrementAndGet(), 3), author.getId());

        Review duplicate = new Review();
        duplicate.setSong(songRepository.findById(first.getSongId()).orElseThrow());
        duplicate.setUser(author);
        duplicate.setRating(BigDecimal.valueOf(1));

        assertThatThrownBy(() -> reviewRepository.saveAndFlush(duplicate))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private ReviewRequestDto reviewRequest(long itunesTrackId, int rating) {
        ReviewRequestDto request = new ReviewRequestDto();
        request.setItunesTrackId(itunesTrackId);
        request.setTitle("Test Song " + itunesTrackId);
        request.setArtist("Test Artist");
        request.setRating(BigDecimal.valueOf(rating));
        request.setComment("첫 감상");
        return request;
    }
}
