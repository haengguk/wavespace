package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.RatingSummaryResponseDto;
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
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@PostgreSqlIntegrationTest
class ReviewWriteIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    private static final int CONCURRENT_ROUNDS = 5;
    private static final int CONCURRENT_USERS = 8;

    @Autowired
    private ReviewService reviewService;
    @Autowired
    private SongService songService;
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
    void 같은_곡의_두_판에_한_명씩_평가하면_두_판_모두_합친_평가를_갖는다() {
        Versions versions = versions();
        User other = newUser();

        ReviewResponseDto first = reviewService.addReview(reviewRequest(versions.koreanTrackId(), 4), author.getId());
        ReviewResponseDto second = reviewService.addReview(reviewRequest(versions.americanTrackId(), 5), other.getId());

        assertThat(second.getSongId()).isNotEqualTo(first.getSongId());
        assertStats(versions, 2, 4.5);
        for (Long songId : List.of(first.getSongId(), second.getSongId())) {
            RatingSummaryResponseDto summary = songService.getRatingSummary(songId);
            assertThat(summary.reviewCount()).isEqualTo(2);
            assertThat(summary.averageRating()).isEqualTo(4.5);
            assertThat(summary.writtenReviewCount()).isEqualTo(2);
        }
    }

    @Test
    void 한_판의_평가를_고치거나_지우거나_숨기면_모든_판의_집계가_함께_바뀐다() {
        Versions versions = versions();
        ReviewResponseDto first = reviewService.addReview(reviewRequest(versions.koreanTrackId(), 4), author.getId());
        ReviewResponseDto second = reviewService.addReview(reviewRequest(versions.americanTrackId(), 5),
                newUser().getId());
        ReviewResponseDto third = reviewService.addReview(reviewRequest(versions.americanTrackId(), 3),
                newUser().getId());
        assertStats(versions, 3, 4.0);

        ReviewUpdateRequestDto update = new ReviewUpdateRequestDto();
        update.setRating(BigDecimal.valueOf(1));
        reviewService.updateReview(first.getId(), update, author.getId());
        assertStats(versions, 3, 3.0);

        reviewService.deleteReview(first.getId(), author.getId());
        assertStats(versions, 2, 4.0);

        reviewService.hideReview(third.getId());
        assertStats(versions, 1, 5.0);

        reviewService.hideReview(second.getId());
        assertStats(versions, 0, 0.0);
    }

    @Test
    void 이미_평가한_곡은_다른_판에서도_충돌로_거절하고_지우면_다시_쓸_수_있다() {
        Versions versions = versions();
        ReviewResponseDto first = reviewService.addReview(reviewRequest(versions.koreanTrackId(), 4), author.getId());

        assertThatThrownBy(() -> reviewService.addReview(reviewRequest(versions.americanTrackId(), 5), author.getId()))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.CONFLICT);
        assertStats(versions, 1, 4.0);

        reviewService.deleteReview(first.getId(), author.getId());
        reviewService.addReview(reviewRequest(versions.americanTrackId(), 5), author.getId());
        assertStats(versions, 1, 5.0);
    }

    @Test
    void 두_판에_동시에_평가해도_빠지는_평가가_없다() throws Exception {
        for (int round = 0; round < CONCURRENT_ROUNDS; round++) {
            Versions versions = versions();
            List<Callable<Object>> actions = new ArrayList<>();
            for (int index = 0; index < CONCURRENT_USERS; index++) {
                User user = newUser();
                long trackId = index % 2 == 0 ? versions.koreanTrackId() : versions.americanTrackId();
                int rating = index % 2 == 0 ? 4 : 5;
                actions.add(() -> reviewService.addReview(reviewRequest(trackId, rating), user.getId()));
            }

            assertThat(runConcurrently(actions)).isEmpty();

            assertStats(versions, CONCURRENT_USERS, 4.5);
        }
    }

    @Test
    void 같은_사람이_두_판에_동시에_평가하면_하나만_저장된다() throws Exception {
        for (int round = 0; round < CONCURRENT_ROUNDS; round++) {
            Versions versions = versions();
            User user = newUser();

            List<Throwable> failures = runConcurrently(List.of(
                    () -> reviewService.addReview(reviewRequest(versions.koreanTrackId(), 4), user.getId()),
                    () -> reviewService.addReview(reviewRequest(versions.americanTrackId(), 4), user.getId())));

            assertThat(failures).singleElement().isInstanceOf(BusinessException.class)
                    .hasFieldOrPropertyWithValue("errorCode", ErrorCode.CONFLICT);
            assertThat(reviewRepository.findByUserIdAndDeletedAtIsNullOrderByCreatedAtDesc(user.getId())).hasSize(1);
            assertStats(versions, 1, 4.0);
        }
    }

    // 다른 판이 처음 저장되며 묶이는 순간에 먼저 있던 판의 평가가 함께 들어오는 경우
    @Test
    void 평가하는_사이_새_판이_묶여도_모든_판의_집계가_같다() throws Exception {
        for (int round = 0; round < CONCURRENT_ROUNDS; round++) {
            Versions versions = stubVersions();
            songService.findOrCreate(versions.koreanTrackId());
            User koreanRater = newUser();
            User americanRater = newUser();

            assertThat(runConcurrently(List.of(
                    () -> reviewService.addReview(reviewRequest(versions.koreanTrackId(), 4), koreanRater.getId()),
                    () -> reviewService.addReview(reviewRequest(versions.americanTrackId(), 5), americanRater.getId()))))
                    .isEmpty();

            assertStats(versions, 2, 4.5);
        }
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

    private record Versions(long koreanTrackId, long americanTrackId) {
    }

    // 두 판을 모두 저장해 묶어 둔 상태
    private Versions versions() {
        Versions versions = stubVersions();
        songService.findOrCreate(versions.koreanTrackId());
        songService.findOrCreate(versions.americanTrackId());
        return versions;
    }

    private Versions stubVersions() {
        Versions versions = new Versions(SEQUENCE.incrementAndGet(), SEQUENCE.incrementAndGet());
        ItunesLookupStub.stubSameSong(musicSearchService, SEQUENCE.incrementAndGet(), versions.koreanTrackId(),
                versions.americanTrackId());
        return versions;
    }

    private void assertStats(Versions versions, int count, double average) {
        for (long trackId : List.of(versions.koreanTrackId(), versions.americanTrackId())) {
            Song song = songRepository.findByItunesTrackId(trackId).orElseThrow();
            assertThat(song.getReviewCount()).isEqualTo(count);
            assertThat(song.getAverageRating()).isEqualTo(average);
        }
    }

    private User newUser() {
        return userRepository.save(new User("review-writer-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private List<Throwable> runConcurrently(List<Callable<Object>> actions) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(actions.size());
        CountDownLatch start = new CountDownLatch(1);
        List<Throwable> failures = new ArrayList<>();
        try {
            List<Future<Object>> futures = new ArrayList<>();
            for (Callable<Object> action : actions) {
                futures.add(executor.submit(() -> {
                    start.await();
                    return action.call();
                }));
            }
            start.countDown();
            for (Future<Object> future : futures) {
                try {
                    future.get(30, TimeUnit.SECONDS);
                } catch (ExecutionException e) {
                    failures.add(e.getCause());
                }
            }
        } finally {
            executor.shutdownNow();
        }
        return failures;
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
