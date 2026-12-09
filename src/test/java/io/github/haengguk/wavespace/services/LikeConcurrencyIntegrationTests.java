package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.PostCommentLikeResponseDto;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.SongLike;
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
import io.github.haengguk.wavespace.repositories.SongLikeRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.NotificationRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@PostgreSqlIntegrationTest
class LikeConcurrencyIntegrationTests {

    private static final int USER_COUNT = 12;

    @Autowired
    private SongService songService;
    @Autowired
    private PostService postService;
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
    private SongLikeRepository songLikeRepository;
    @Autowired
    private PostLikeRepository postLikeRepository;
    @Autowired
    private ReviewLikeRepository reviewLikeRepository;
    @Autowired
    private PostCommentLikeRepository postCommentLikeRepository;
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
    void 여러_사용자가_동시에_곡을_좋아요해도_개수가_유실되지_않는다() throws Exception {
        Song song = songRepository.save(song("동시성 테스트 곡"));
        List<User> users = createUsers(USER_COUNT);

        runConcurrently(users, user -> songService.toggleSongLike(song.getId(), user.getId()));

        Song result = songRepository.findById(song.getId()).orElseThrow();
        assertThat(result.getLikeCount()).isEqualTo(USER_COUNT);
        assertThat(songLikeRepository.countBySongId(song.getId())).isEqualTo(USER_COUNT);
    }

    @Test
    void 여러_사용자가_동시에_게시글을_좋아요해도_개수가_유실되지_않는다() throws Exception {
        List<User> users = createUsers(USER_COUNT);
        Post post = new Post();
        post.setTitle("동시성 테스트 게시글");
        post.setContent("내용");
        post.setUser(users.get(0));
        post = postRepository.save(post);
        Long postId = post.getId();

        runConcurrently(users, user -> postService.togglePostLike(postId, user.getId()));

        Post result = postRepository.findById(postId).orElseThrow();
        assertThat(result.getLikeCount()).isEqualTo(USER_COUNT);
        assertThat(postLikeRepository.countByPostId(postId)).isEqualTo(USER_COUNT);
    }

    @Test
    void 여러_사용자가_동시에_리뷰를_좋아요해도_개수가_유실되지_않는다() throws Exception {
        List<User> users = createUsers(USER_COUNT);
        Song song = songRepository.save(song("리뷰 대상 곡"));
        Review review = new Review();
        review.setSong(song);
        review.setUser(users.get(0));
        review.setRating(BigDecimal.valueOf(5));
        review.setComment("리뷰");
        review = reviewRepository.save(review);
        Long reviewId = review.getId();

        runConcurrently(users, user -> reviewService.toggleReviewLike(reviewId, user.getId()));

        Review result = reviewRepository.findById(reviewId).orElseThrow();
        assertThat(result.getLikeCount()).isEqualTo(USER_COUNT);
        assertThat(reviewLikeRepository.countByReviewId(reviewId)).isEqualTo(USER_COUNT);
    }

    @Test
    void 여러_사용자가_동시에_댓글을_좋아요해도_개수가_유실되지_않는다() throws Exception {
        List<User> users = createUsers(USER_COUNT);
        Post post = new Post();
        post.setTitle("댓글 대상 게시글");
        post.setContent("내용");
        post.setUser(users.get(0));
        post = postRepository.save(post);

        PostComment comment = new PostComment();
        comment.setPost(post);
        comment.setUser(users.get(0));
        comment.setComment("댓글");
        comment = postCommentRepository.save(comment);
        Long commentId = comment.getId();

        Queue<PostCommentLikeResponseDto> responses = new ConcurrentLinkedQueue<>();
        runConcurrently(users, user -> responses.add(postCommentService.toggleCommentLike(commentId, user.getId())));

        PostComment result = postCommentRepository.findById(commentId).orElseThrow();
        assertThat(result.getLikeCount()).isEqualTo(USER_COUNT);
        assertThat(postCommentLikeRepository.countByPostCommentId(commentId)).isEqualTo(USER_COUNT);
        // 행 잠금으로 차례대로 반영되므로 각 응답의 개수는 1부터 USER_COUNT까지 겹치지 않음
        assertThat(responses).allMatch(PostCommentLikeResponseDto::liked);
        assertThat(responses.stream().map(PostCommentLikeResponseDto::likeCount).sorted().toList())
                .isEqualTo(IntStream.rangeClosed(1, USER_COUNT).boxed().toList());
    }

    @Test
    void 같은_사용자의_동시_곡_좋아요_두_번은_최종적으로_취소된다() throws Exception {
        Song song = songRepository.save(song("중복 요청 테스트 곡"));
        User user = createUsers(1).get(0);

        runConcurrently(List.of(user, user), current -> songService.toggleSongLike(song.getId(), current.getId()));

        Song result = songRepository.findById(song.getId()).orElseThrow();
        assertThat(result.getLikeCount()).isZero();
        assertThat(songLikeRepository.countBySongId(song.getId())).isZero();
    }

    @Test
    void 같은_사용자와_곡의_좋아요는_유니크_제약조건으로_중복되지_않는다() {
        Song song = songRepository.save(song("유니크 제약조건 테스트 곡"));
        User user = createUsers(1).get(0);
        songLikeRepository.saveAndFlush(new SongLike(user, song));

        assertThatThrownBy(() -> songLikeRepository.saveAndFlush(new SongLike(user, song)))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThat(songLikeRepository.countBySongId(song.getId())).isEqualTo(1);
    }

    @Test
    void 동시성_스레드의_예외는_테스트_실패로_전달된다() {
        User user = new User("thread-failure-user", "password");

        assertThatThrownBy(() -> runConcurrently(List.of(user), ignored -> {
            throw new IllegalStateException("thread failure");
        }))
                .isInstanceOf(ExecutionException.class)
                .hasCauseInstanceOf(IllegalStateException.class);
    }

    private List<User> createUsers(int count) {
        List<User> users = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            users.add(new User("concurrent-user-" + index, "password"));
        }
        return userRepository.saveAll(users);
    }

    private Song song(String title) {
        Song song = new Song();
        song.setTitle(title);
        song.setArtist("테스트 아티스트");
        return song;
    }

    private void runConcurrently(List<User> users, Consumer<User> action) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(users.size());
        CountDownLatch ready = new CountDownLatch(users.size());
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();

        try {
            for (User user : users) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    action.accept(user);
                    return null;
                }));
            }

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            for (Future<?> future : futures) {
                future.get(15, TimeUnit.SECONDS);
            }
        } finally {
            executor.shutdownNow();
            executor.awaitTermination(5, TimeUnit.SECONDS);
        }
    }
}
