package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.PostCommentRequestDto;
import io.github.haengguk.wavespace.dto.PostCommentResponseDto;
import io.github.haengguk.wavespace.dto.ReviewRequestDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.ReviewUpdateRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.PostCommentLikeRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.repositories.PostLikeRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewLikeRepository;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.ReviewStats;
import io.github.haengguk.wavespace.repositories.SongLikeRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.NotificationRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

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

@PostgreSqlIntegrationTest
class CounterConsistencyIntegrationTests {

    private static final int USER_COUNT = 10;
    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private ReviewService reviewService;
    @Autowired
    private PostCommentService postCommentService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private NotificationRepository notificationRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private PostRepository postRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ActivityRepository activityRepository;
    @Autowired
    private FollowRepository followRepository;
    @Autowired
    private PostCommentRepository postCommentRepository;
    @Autowired
    private PostCommentLikeRepository postCommentLikeRepository;
    @Autowired
    private ReviewLikeRepository reviewLikeRepository;
    @Autowired
    private PostLikeRepository postLikeRepository;
    @Autowired
    private SongLikeRepository songLikeRepository;
    @Autowired
    private ListenLaterRepository listenLaterRepository;
    @Autowired
    private ListenRepository listenRepository;

    @BeforeEach
    void clearData() {
        postCommentLikeRepository.deleteAllInBatch();
        reviewLikeRepository.deleteAllInBatch();
        postLikeRepository.deleteAllInBatch();
        songLikeRepository.deleteAllInBatch();
        listenRepository.deleteAllInBatch();
        listenLaterRepository.deleteAllInBatch();
        postCommentRepository.deleteAllInBatch();
        activityRepository.deleteAllInBatch();
        followRepository.deleteAllInBatch();
        reviewRepository.deleteAllInBatch();
        postRepository.deleteAllInBatch();
        songRepository.deleteAllInBatch();
        notificationRepository.deleteAllInBatch();
        userRepository.deleteAllInBatch();
    }

    @Test
    void 여러_사용자가_동시에_댓글을_써도_게시글_댓글수가_유실되지_않는다() throws Exception {
        List<User> users = createUsers(USER_COUNT);
        Post post = savePost(users.get(0));

        List<Callable<Object>> actions = new ArrayList<>();
        for (User user : users) {
            actions.add(() -> {
                PostCommentRequestDto request = new PostCommentRequestDto();
                request.setComment("동시 댓글");
                return postCommentService.addComment(post.getId(), request, user.getId());
            });
        }
        assertThat(runConcurrently(actions)).isEmpty();

        assertThat(postRepository.findById(post.getId()).orElseThrow().getCommentCount()).isEqualTo(USER_COUNT);
    }

    @Test
    void 같은_댓글을_동시에_두_번_삭제해도_댓글수는_한_번만_줄어든다() throws Exception {
        List<User> users = createUsers(2);
        User author = users.get(0);
        Post post = savePost(author);
        PostCommentRequestDto request = new PostCommentRequestDto();
        request.setComment("삭제 대상");
        postCommentService.addComment(post.getId(), request, users.get(1).getId());
        PostCommentResponseDto target = postCommentService.addComment(post.getId(), request, author.getId());

        Callable<Object> delete = () -> {
            postCommentService.deleteComment(post.getId(), target.getId(), author.getId());
            return null;
        };
        List<Throwable> failures = runConcurrently(List.of(delete, delete));

        assertThat(failures).hasSize(1).allMatch(e -> e instanceof BusinessException business && business.getErrorCode() == ErrorCode.NOT_FOUND);
        assertThat(postRepository.findById(post.getId()).orElseThrow().getCommentCount()).isEqualTo(1);
    }

    @Test
    void 여러_사용자가_동시에_리뷰를_써도_곡_통계가_집계와_일치한다() throws Exception {
        List<User> users = createUsers(USER_COUNT);
        Song song = saveSong();

        List<Callable<Object>> actions = new ArrayList<>();
        for (int index = 0; index < users.size(); index++) {
            User user = users.get(index);
            int rating = 1 + index % 5;
            actions.add(() -> reviewService.addReview(reviewRequest(song.getItunesTrackId(), rating), user.getId()));
        }
        assertThat(runConcurrently(actions)).isEmpty();

        assertStatsMatchAggregate(song.getId(), USER_COUNT);
    }

    @Test
    void 리뷰를_동시에_수정하고_삭제해도_곡_통계가_집계와_일치한다() throws Exception {
        List<User> users = createUsers(USER_COUNT);
        Song song = saveSong();
        List<ReviewResponseDto> reviews = new ArrayList<>();
        for (User user : users) {
            reviews.add(reviewService.addReview(reviewRequest(song.getItunesTrackId(), 3), user.getId()));
        }

        List<Callable<Object>> actions = new ArrayList<>();
        for (int index = 0; index < USER_COUNT; index++) {
            User user = users.get(index);
            Long reviewId = reviews.get(index).getId();
            if (index % 2 == 0) {
                actions.add(() -> {
                    ReviewUpdateRequestDto update = new ReviewUpdateRequestDto();
                    update.setRating(BigDecimal.valueOf(5));
                    update.setComment("수정");
                    return reviewService.updateReview(reviewId, update, user.getId());
                });
            } else {
                actions.add(() -> {
                    reviewService.deleteReview(reviewId, user.getId());
                    return null;
                });
            }
        }
        assertThat(runConcurrently(actions)).isEmpty();

        assertStatsMatchAggregate(song.getId(), USER_COUNT / 2);
    }

    private void assertStatsMatchAggregate(Long songId, int expectedCount) {
        ReviewStats stats = reviewRepository.findStatsBySongIds(List.of(songId));
        Song reloaded = songRepository.findById(songId).orElseThrow();
        assertThat(stats.reviewCount()).isEqualTo(expectedCount);
        assertThat(reloaded.getReviewCount()).isEqualTo(expectedCount);
        assertThat(reloaded.getAverageRating()).isEqualTo(Math.round(stats.averageRating() * 10.0) / 10.0);
    }

    private ReviewRequestDto reviewRequest(Long itunesTrackId, int rating) {
        ReviewRequestDto request = new ReviewRequestDto();
        request.setItunesTrackId(itunesTrackId);
        request.setTitle("카운터 테스트 곡");
        request.setArtist("테스트 아티스트");
        request.setRating(BigDecimal.valueOf(rating));
        request.setComment("리뷰");
        return request;
    }

    private Song saveSong() {
        Song song = new Song();
        song.setItunesTrackId(SEQUENCE.incrementAndGet());
        song.setTitle("카운터 테스트 곡");
        song.setArtist("테스트 아티스트");
        return songRepository.save(song);
    }

    private Post savePost(User author) {
        Post post = new Post();
        post.setTitle("카운터 테스트 게시글");
        post.setContent("내용");
        post.setUser(author);
        return postRepository.save(post);
    }

    private List<User> createUsers(int count) {
        List<User> users = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            users.add(new User("counter-user-" + SEQUENCE.incrementAndGet(), "password"));
        }
        return userRepository.saveAll(users);
    }

    // 모든 작업을 같은 순간에 시작시키고, 각 작업에서 발생한 예외를 모아 돌려준다.
    private List<Throwable> runConcurrently(List<Callable<Object>> actions) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(actions.size());
        CountDownLatch ready = new CountDownLatch(actions.size());
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Object>> futures = new ArrayList<>();
        List<Throwable> failures = new ArrayList<>();

        try {
            for (Callable<Object> action : actions) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    return action.call();
                }));
            }

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            for (Future<Object> future : futures) {
                try {
                    future.get(20, TimeUnit.SECONDS);
                } catch (ExecutionException e) {
                    failures.add(e.getCause());
                }
            }
        } finally {
            executor.shutdownNow();
            executor.awaitTermination(5, TimeUnit.SECONDS);
        }
        return failures;
    }
}
