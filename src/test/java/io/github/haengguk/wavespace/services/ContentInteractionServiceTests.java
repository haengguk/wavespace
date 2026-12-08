package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.FanartProperties;
import io.github.haengguk.wavespace.config.ReviewTrendingProperties;
import io.github.haengguk.wavespace.dto.SongStatusResponseDto;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.PostCommentLike;
import io.github.haengguk.wavespace.models.PostLike;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.ReviewLike;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.SongLike;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.ListenStats;
import io.github.haengguk.wavespace.repositories.PostCommentLikeRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.repositories.PostLikeRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewBrowseRepository;
import io.github.haengguk.wavespace.repositories.ReviewLikeRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.ReviewStats;
import io.github.haengguk.wavespace.repositories.SongLikeRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ContentInteractionServiceTests {

    private static final Clock FIXED_CLOCK =
            Clock.fixed(Instant.parse("2026-12-03T03:00:00Z"), ZoneId.of("Asia/Seoul"));

    @Mock
    private ActivityRepository activityRepository;
    @Mock
    private SongRepository songRepository;
    @Mock
    private MusicSearchService musicSearchService;
    @Mock
    private TransactionTemplate transactionTemplate;
    @Mock
    private UserRepository userRepository;
    @Mock
    private SongLikeRepository songLikeRepository;
    @Mock
    private ListenLaterRepository listenLaterRepository;
    @Mock
    private ListenRepository listenRepository;
    @Mock
    private ReviewRepository reviewRepository;
    @Mock
    private ReviewLikeRepository reviewLikeRepository;
    @Mock
    private PostRepository postRepository;
    @Mock
    private PostLikeRepository postLikeRepository;
    @Mock
    private PostCommentRepository postCommentRepository;
    @Mock
    private PostCommentLikeRepository postCommentLikeRepository;

    private SongService songService;
    private ReviewService reviewService;
    private PostService postService;
    private PostCommentService postCommentService;
    private User user;
    private Song song;

    @BeforeEach
    void setUp() {
        songService = new SongService(songRepository, songLikeRepository, listenLaterRepository, listenRepository, reviewRepository,
                musicSearchService, userRepository);
        reviewService = new ReviewService(reviewRepository, songService, reviewLikeRepository, transactionTemplate,
                userRepository, activityRepository,
                mock(AlbumService.class), mock(AlbumRepository.class), mock(NotificationService.class),
                mock(ListenService.class), mock(ReviewBrowseRepository.class), mock(ArtistRepository.class),
                mock(ItunesArtistResolver.class), FIXED_CLOCK, new ReviewTrendingProperties(7, 2),
                new ArtistMediaResolver(new FanartProperties("", "", null, null, 0, null, null, null)),
                mock(ArtistDigTrackOnDemandService.class));
        postService = new PostService(postRepository, songService, postLikeRepository, userRepository, transactionTemplate,
                activityRepository, mock(NotificationService.class), mock(SongRepository.class), Clock.systemDefaultZone(), 30);
        postCommentService = new PostCommentService(postRepository, postCommentRepository, postCommentLikeRepository,
                userRepository, mock(NotificationService.class));

        user = new User();
        user.setId(1L);
        lenient().when(userRepository.getReferenceById(1L)).thenReturn(user);
        song = new Song();
        song.setId(10L);
    }

    @Test
    void 곡_좋아요가_없으면_추가하고_개수를_증가시킨다() {
        song.increaseLikeCount();
        song.increaseLikeCount();
        when(songRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(song));
        when(songLikeRepository.findBySongAndUser(song, user)).thenReturn(Optional.empty());

        songService.toggleSongLike(10L, user.getId());

        assertThat(song.getLikeCount()).isEqualTo(3);
        verify(songLikeRepository).save(any(SongLike.class));
    }

    @Test
    void 곡_좋아요를_취소해도_개수는_음수가_되지_않는다() {
        SongLike existingLike = new SongLike(user, song);
        when(songRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(song));
        when(songLikeRepository.findBySongAndUser(song, user)).thenReturn(Optional.of(existingLike));

        songService.toggleSongLike(10L, user.getId());

        assertThat(song.getLikeCount()).isZero();
        verify(songLikeRepository).delete(existingLike);
        verify(songLikeRepository, never()).save(any(SongLike.class));
    }

    @Test
    void 곡_상태는_좋아요_나중에듣기_리뷰_기록을_함께_반환한다() {
        when(songRepository.findById(10L)).thenReturn(Optional.of(song));
        when(songLikeRepository.existsBySongIdAndUserId(10L, 1L)).thenReturn(true);
        when(listenLaterRepository.existsBySongIdAndUserId(10L, 1L)).thenReturn(true);
        when(listenRepository.findStatsBySong(1L, 10L)).thenReturn(new ListenStats(3L, LocalDate.of(2026, 11, 30)));
        when(reviewRepository.findBySongIdAndUserIdAndDeletedAtIsNull(10L, 1L))
                .thenReturn(Optional.of(review((byte) 4)));

        SongStatusResponseDto result = songService.getSongStatus(10L, user.getId());

        assertThat(result.isLiked()).isTrue();
        assertThat(result.isListenLater()).isTrue();
        assertThat(result.getListenCount()).isEqualTo(3);
        assertThat(result.getLastListenedOn()).isEqualTo(LocalDate.of(2026, 11, 30));
        assertThat(result.isReviewed()).isTrue();
        assertThat(result.getMyReview().getRating()).isEqualByComparingTo("4");
    }

    @Test
    void 리뷰_통계는_개수와_소수점_첫째자리_평균을_저장한다() {
        when(songRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(song));
        when(reviewRepository.findStatsBySongId(10L)).thenReturn(new ReviewStats(3L, 28.0 / 3));

        songService.updateSongStats(10L);

        assertThat(song.getReviewCount()).isEqualTo(3);
        assertThat(song.getAverageRating()).isEqualTo(4.7);
    }

    @Test
    void 리뷰가_모두_삭제되면_통계를_0으로_되돌린다() {
        song.applyReviewStats(2, 3.5);
        when(songRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(song));
        when(reviewRepository.findStatsBySongId(10L)).thenReturn(new ReviewStats(0L, null));

        songService.updateSongStats(10L);

        assertThat(song.getReviewCount()).isZero();
        assertThat(song.getAverageRating()).isZero();
    }

    @Test
    void 게시글_좋아요는_추가와_개수_증가를_같이_처리한다() {
        Post post = new Post();
        post.setId(20L);
        post.increaseLikeCount();
        when(postRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(post));
        when(postLikeRepository.findByUserAndPost(user, post)).thenReturn(Optional.empty());

        postService.togglePostLike(20L, user.getId());

        assertThat(post.getLikeCount()).isEqualTo(2);
        verify(postLikeRepository).save(any(PostLike.class));
    }

    @Test
    void 리뷰_좋아요를_누르면_서비스_시각으로_누른_시각을_저장한다() {
        Review review = review((byte) 5);
        review.setId(31L);
        when(reviewRepository.findByIdForUpdate(31L)).thenReturn(Optional.of(review));
        when(reviewLikeRepository.findByReviewAndUser(review, user)).thenReturn(Optional.empty());

        reviewService.toggleReviewLike(31L, user.getId());

        ArgumentCaptor<ReviewLike> saved = ArgumentCaptor.forClass(ReviewLike.class);
        verify(reviewLikeRepository).save(saved.capture());
        assertThat(saved.getValue().getCreatedAt()).isEqualTo(LocalDateTime.of(2026, 12, 3, 12, 0));
        assertThat(review.getLikeCount()).isEqualTo(1);
    }

    @Test
    void 리뷰_좋아요를_취소하면_개수를_감소시킨다() {
        Review review = review((byte) 5);
        review.setId(30L);
        review.increaseLikeCount();
        review.increaseLikeCount();
        review.increaseLikeCount();
        ReviewLike existingLike = new ReviewLike(user, review, null);
        when(reviewRepository.findByIdForUpdate(30L)).thenReturn(Optional.of(review));
        when(reviewLikeRepository.findByReviewAndUser(review, user)).thenReturn(Optional.of(existingLike));

        reviewService.toggleReviewLike(30L, user.getId());

        assertThat(review.getLikeCount()).isEqualTo(2);
        verify(reviewLikeRepository).delete(existingLike);
    }

    @Test
    void 댓글_좋아요가_없으면_추가하고_개수를_증가시킨다() {
        PostComment comment = new PostComment();
        comment.setId(40L);
        when(postCommentRepository.findByIdForUpdate(40L)).thenReturn(Optional.of(comment));
        when(postCommentLikeRepository.findByUserAndPostComment(user, comment)).thenReturn(Optional.empty());

        postCommentService.toggleCommentLike(40L, user.getId());

        assertThat(comment.getLikeCount()).isEqualTo(1);
        verify(postCommentLikeRepository).save(any(PostCommentLike.class));
    }

    private Review review(byte rating) {
        Review review = new Review();
        review.setSong(song);
        review.setRating(BigDecimal.valueOf(rating));
        return review;
    }
}
