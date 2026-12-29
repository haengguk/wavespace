package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.dto.PostRequestDto;
import io.github.haengguk.wavespace.dto.ReviewRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.CatalogStatus;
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
import io.github.haengguk.wavespace.repositories.SongLikeRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.NotificationRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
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
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@PostgreSqlIntegrationTest
class SongCreationIntegrationTests {

    private static final int REQUEST_COUNT = 6;
    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @MockitoBean
    private MusicSearchService musicSearchService;

    @Autowired
    private ReviewService reviewService;
    @Autowired
    private PostService postService;
    @Autowired
    private SongService songService;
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
    @Autowired
    private PlatformTransactionManager transactionManager;

    @BeforeEach
    void setUp() {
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
        ItunesLookupStub.stubAnyTrack(musicSearchService);
    }

    @Test
    void 새_곡은_클라이언트가_보낸_정보가_아니라_iTunes_조회_결과로_저장된다() {
        long trackId = SEQUENCE.incrementAndGet();
        User user = createUsers(1).get(0);
        ReviewRequestDto request = reviewRequest(trackId);
        request.setTitle("조작된 제목");
        request.setArtist("조작된 아티스트");

        reviewService.addReview(request, user.getId());

        Song song = songRepository.findByItunesTrackId(trackId).orElseThrow();
        assertThat(song.getTitle()).isEqualTo("Test Song " + trackId);
        assertThat(song.getArtist()).isEqualTo("Test Artist");
        assertThat(song.getReleaseYear()).isEqualTo(2020);
    }

    @Test
    void 아티스트_이름이_열보다_긴_곡도_처음_저장할_수_있다() {
        long trackId = SEQUENCE.incrementAndGet();
        ItunesResultDto longName = new ItunesResultDto();
        longName.setTrackId(trackId);
        longName.setTrackName("Now N New 2021");
        longName.setArtistName("가".repeat(377));
        when(musicSearchService.lookupTrack(trackId)).thenReturn(Optional.of(longName));

        Song song = songService.findOrCreate(trackId);

        assertThat(song.getArtist()).isEqualTo("가".repeat(255));
    }

    @Test
    void 새_곡은_아티스트_앨범_ID와_스토어_정보를_함께_저장한다() {
        long trackId = SEQUENCE.incrementAndGet();
        User user = createUsers(1).get(0);

        reviewService.addReview(reviewRequest(trackId), user.getId());

        Song song = songRepository.findByItunesTrackId(trackId).orElseThrow();
        assertThat(song.getItunesArtistId()).isEqualTo(777L);
        assertThat(song.getItunesCollectionId()).isEqualTo(888L);
        assertThat(song.getStoreUrl()).isEqualTo("https://music.apple.com/kr/album/test/888?i=" + trackId);
        assertThat(song.getStoreCountry()).isEqualTo("KR");
        assertThat(song.getCatalogStatus()).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(song.getMetadataCheckedAt()).isNotNull();
    }

    @Test
    void 이미_저장된_곡은_iTunes를_다시_조회하지_않는다() {
        long trackId = SEQUENCE.incrementAndGet();
        List<User> users = createUsers(2);

        reviewService.addReview(reviewRequest(trackId), users.get(0).getId());
        reviewService.addReview(reviewRequest(trackId), users.get(1).getId());

        verify(musicSearchService, times(1)).lookupTrack(trackId);
        assertThat(songRepository.count()).isEqualTo(1);
    }

    @Test
    void 같은_새_곡으로_리뷰와_추천글을_동시에_써도_곡은_하나만_생성된다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        List<User> users = createUsers(REQUEST_COUNT);
        // 조회가 느려도 모든 요청이 곡이 없는 상태에서 동시에 생성을 시도하게 한다.
        when(musicSearchService.lookupTrack(anyLong())).thenAnswer(invocation -> {
            Thread.sleep(300);
            return Optional.of(track(invocation.getArgument(0)));
        });

        List<Callable<Object>> actions = new ArrayList<>();
        for (int index = 0; index < REQUEST_COUNT; index++) {
            User user = users.get(index);
            if (index % 2 == 0) {
                actions.add(() -> reviewService.addReview(reviewRequest(trackId), user.getId()));
            } else {
                actions.add(() -> postService.addPost(songPost(trackId), user.getId()));
            }
        }

        assertThat(runConcurrently(actions)).isEmpty();

        assertThat(songRepository.count()).isEqualTo(1);
        assertThat(reviewRepository.count()).isEqualTo(REQUEST_COUNT / 2);
        assertThat(postRepository.count()).isEqualTo(REQUEST_COUNT / 2);
    }

    @Test
    void iTunes에_없는_곡은_400으로_거절하고_곡을_만들지_않는다() {
        long trackId = SEQUENCE.incrementAndGet();
        when(musicSearchService.lookupTrack(trackId)).thenReturn(Optional.empty());
        User user = createUsers(1).get(0);

        assertThatThrownBy(() -> reviewService.addReview(reviewRequest(trackId), user.getId()))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.BAD_REQUEST);

        assertThat(songRepository.count()).isZero();
        assertThat(reviewRepository.count()).isZero();
    }

    @Test
    void iTunes_장애는_그대로_전달하고_곡을_만들지_않는다() {
        long trackId = SEQUENCE.incrementAndGet();
        when(musicSearchService.lookupTrack(trackId))
                .thenThrow(new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, "연결 실패"));
        User user = createUsers(1).get(0);

        assertThatThrownBy(() -> postService.addPost(songPost(trackId), user.getId()))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.EXTERNAL_API_UNAVAILABLE);

        assertThat(songRepository.count()).isZero();
        assertThat(postRepository.count()).isZero();
    }

    @Test
    void 곡을_고르지_않은_글은_iTunes를_조회하지_않는다() {
        User user = createUsers(1).get(0);
        PostRequestDto request = songPost(SEQUENCE.incrementAndGet());
        request.setItunesTrackId(null);

        postService.addPost(request, user.getId());

        verify(musicSearchService, never()).lookupTrack(anyLong());
        assertThat(songRepository.count()).isZero();
    }

    @Test
    void 트랜잭션_안에서는_곡_생성을_호출할_수_없다() {
        TransactionTemplate transactionTemplate = new TransactionTemplate(transactionManager);

        assertThatThrownBy(() -> transactionTemplate.executeWithoutResult(
                status -> songService.findOrCreate(SEQUENCE.incrementAndGet())))
                .isInstanceOf(IllegalTransactionStateException.class);
    }

    private ItunesResultDto track(Long trackId) {
        ItunesResultDto result = new ItunesResultDto();
        result.setTrackId(trackId);
        result.setTrackName("Test Song " + trackId);
        result.setArtistName("Test Artist");
        result.setReleaseDate("2020-05-01T07:00:00Z");
        return result;
    }

    private ReviewRequestDto reviewRequest(long trackId) {
        ReviewRequestDto request = new ReviewRequestDto();
        request.setItunesTrackId(trackId);
        request.setRating(BigDecimal.valueOf(4));
        request.setComment("리뷰");
        return request;
    }

    private PostRequestDto songPost(long trackId) {
        PostRequestDto request = new PostRequestDto();
        request.setTitle("추천합니다");
        request.setContent("내용");
        request.setItunesTrackId(trackId);
        return request;
    }

    private List<User> createUsers(int count) {
        List<User> users = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            users.add(new User("song-creator-" + SEQUENCE.incrementAndGet(), "password"));
        }
        return userRepository.saveAll(users);
    }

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
                    future.get(30, TimeUnit.SECONDS);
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
