package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.FanartProperties;
import io.github.haengguk.wavespace.config.ReviewTrendingProperties;
import io.github.haengguk.wavespace.dto.PostCommentLikeResponseDto;
import io.github.haengguk.wavespace.dto.ReviewPageResponseDto;
import io.github.haengguk.wavespace.dto.SongStatusResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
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
import io.github.haengguk.wavespace.repositories.FollowRepository;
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
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.SliceImpl;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyByte;
import static org.mockito.ArgumentMatchers.eq;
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
    private SongVersionService songVersionService;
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
                musicSearchService, userRepository, songVersionService);
        reviewService = new ReviewService(reviewRepository, songService, reviewLikeRepository, transactionTemplate,
                userRepository, activityRepository,
                mock(AlbumService.class), mock(AlbumRepository.class), mock(NotificationService.class),
                mock(ListenService.class), mock(ReviewBrowseRepository.class), mock(ArtistRepository.class),
                mock(ItunesArtistResolver.class), FIXED_CLOCK, new ReviewTrendingProperties(7, 2),
                new ArtistMediaResolver(new FanartProperties("", "", null, null, 0, null, null, null)),
                mock(ArtistDigTrackOnDemandService.class), mock(FollowRepository.class));
        postService = new PostService(postRepository, songService, postLikeRepository, userRepository, transactionTemplate,
                activityRepository, mock(NotificationService.class), mock(SongRepository.class), mock(FollowRepository.class),
                mock(AdminGuard.class), Clock.systemDefaultZone(), 30);
        postCommentService = new PostCommentService(postRepository, postCommentRepository, postCommentLikeRepository,
                userRepository, mock(NotificationService.class));

        user = new User();
        user.setId(1L);
        lenient().when(userRepository.getReferenceById(1L)).thenReturn(user);
        song = new Song();
        song.setId(10L);
        lenient().when(songVersionService.versionIds(10L)).thenReturn(List.of(10L));
        lenient().when(songVersionService.lockVersions(List.of(10L))).thenReturn(List.of(10L));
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
        when(reviewRepository.findBySongIdInAndUserIdAndDeletedAtIsNull(List.of(10L), 1L))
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
        when(songRepository.findAllById(List.of(10L))).thenReturn(List.of(song));
        when(reviewRepository.findStatsBySongIds(List.of(10L))).thenReturn(new ReviewStats(3L, 28.0 / 3));

        songService.updateSongStats(10L);

        assertThat(song.getReviewCount()).isEqualTo(3);
        assertThat(song.getAverageRating()).isEqualTo(4.7);
    }

    @Test
    void 리뷰_통계는_같은_곡의_모든_판에_똑같이_저장한다() {
        Song other = new Song();
        other.setId(11L);
        when(songVersionService.lockVersions(List.of(11L))).thenReturn(List.of(10L, 11L));
        when(songRepository.findAllById(List.of(10L, 11L))).thenReturn(List.of(song, other));
        when(reviewRepository.findStatsBySongIds(List.of(10L, 11L))).thenReturn(new ReviewStats(2L, 9.0));

        songService.updateSongStats(11L);

        assertThat(List.of(song, other)).allSatisfy(version -> {
            assertThat(version.getReviewCount()).isEqualTo(2);
            assertThat(version.getAverageRating()).isEqualTo(4.5);
        });
    }

    @Test
    void 리뷰가_모두_삭제되면_통계를_0으로_되돌린다() {
        song.applyReviewStats(2, 3.5);
        when(songRepository.findAllById(List.of(10L))).thenReturn(List.of(song));
        when(reviewRepository.findStatsBySongIds(List.of(10L))).thenReturn(new ReviewStats(0L, null));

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

        PostCommentLikeResponseDto result = postCommentService.toggleCommentLike(40L, user.getId());

        assertThat(comment.getLikeCount()).isEqualTo(1);
        assertThat(result).isEqualTo(new PostCommentLikeResponseDto(true, 1));
        verify(postCommentLikeRepository).save(any(PostCommentLike.class));
    }

    @Test
    void 댓글_좋아요를_취소하면_잠근_행의_개수에서_뺀_값을_돌려준다() {
        PostComment comment = new PostComment();
        comment.setId(41L);
        // 잠금으로 읽은 행에는 다른 사용자의 좋아요가 이미 반영돼 있음
        comment.increaseLikeCount();
        comment.increaseLikeCount();
        comment.increaseLikeCount();
        PostCommentLike existingLike = new PostCommentLike(user, comment);
        when(postCommentRepository.findByIdForUpdate(41L)).thenReturn(Optional.of(comment));
        when(postCommentLikeRepository.findByUserAndPostComment(user, comment)).thenReturn(Optional.of(existingLike));

        PostCommentLikeResponseDto result = postCommentService.toggleCommentLike(41L, user.getId());

        assertThat(result).isEqualTo(new PostCommentLikeResponseDto(false, 2));
        verify(postCommentLikeRepository).delete(existingLike);
        verify(postCommentLikeRepository, never()).save(any(PostCommentLike.class));
    }

    @Test
    void 곡_리뷰_목록은_페이지_크기를_제한하고_좋아요순_동점을_id로_고정한다() {
        when(reviewRepository.findSliceBySongIdInAndDeletedAtIsNull(eq(List.of(10L)), any(Pageable.class)))
                .thenAnswer(invocation -> new SliceImpl<Review>(List.of(), invocation.getArgument(1), false));

        ReviewPageResponseDto result = reviewService.getReviewBySong(10L, "likes", null, false, -1, 500, null);

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(reviewRepository).findSliceBySongIdInAndDeletedAtIsNull(eq(List.of(10L)), pageable.capture());
        assertThat(pageable.getValue().getPageNumber()).isZero();
        assertThat(pageable.getValue().getPageSize()).isEqualTo(50);
        assertThat(pageable.getValue().getSort())
                .isEqualTo(Sort.by(Sort.Direction.DESC, "likeCount").and(Sort.by(Sort.Direction.DESC, "id")));
        assertThat(result).isEqualTo(new ReviewPageResponseDto(List.of(), 0, 50, true));
    }

    @Test
    void 곡_리뷰_목록은_크기가_없거나_정렬을_모르면_20개씩_최신순이다() {
        when(reviewRepository.findSliceBySongIdInAndDeletedAtIsNull(eq(List.of(10L)), any(Pageable.class)))
                .thenAnswer(invocation -> new SliceImpl<Review>(List.of(), invocation.getArgument(1), true));

        ReviewPageResponseDto result = reviewService.getReviewBySong(10L, "unknown", null, false, 2, 0, null);

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(reviewRepository).findSliceBySongIdInAndDeletedAtIsNull(eq(List.of(10L)), pageable.capture());
        assertThat(pageable.getValue().getPageNumber()).isEqualTo(2);
        assertThat(pageable.getValue().getPageSize()).isEqualTo(ReviewService.SONG_REVIEW_PAGE_SIZE);
        assertThat(pageable.getValue().getSort())
                .isEqualTo(Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
        assertThat(result.last()).isFalse();
    }

    @Test
    void 곡_리뷰_목록에_별점을_주면_반_단위_정수로_바꿔_같은_정렬로_그_별점만_조회한다() {
        when(reviewRepository.findSliceBySongIdInAndRatingHalfAndDeletedAtIsNull(eq(List.of(10L)), eq((byte) 9),
                any(Pageable.class)))
                .thenAnswer(invocation -> new SliceImpl<Review>(List.of(), invocation.getArgument(2), false));

        ReviewPageResponseDto result = reviewService.getReviewBySong(10L, "likes", new BigDecimal("4.50"), false, 1,
                20, null);

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(reviewRepository).findSliceBySongIdInAndRatingHalfAndDeletedAtIsNull(eq(List.of(10L)), eq((byte) 9),
                pageable.capture());
        verify(reviewRepository, never()).findSliceBySongIdInAndDeletedAtIsNull(any(), any());
        assertThat(pageable.getValue().getPageNumber()).isEqualTo(1);
        assertThat(pageable.getValue().getSort())
                .isEqualTo(Sort.by(Sort.Direction.DESC, "likeCount").and(Sort.by(Sort.Direction.DESC, "id")));
        assertThat(result.last()).isTrue();
    }

    @Test
    void 곡_리뷰_목록에_hasText를_주면_별점_조건과_정렬은_같게_글_있는_리뷰만_조회한다() {
        when(reviewRepository.findWrittenSliceBySongIds(eq(List.of(10L)), any(Pageable.class)))
                .thenAnswer(invocation -> new SliceImpl<Review>(List.of(), invocation.getArgument(1), false));
        when(reviewRepository.findWrittenSliceBySongIdsAndRatingHalf(eq(List.of(10L)), eq((byte) 9), any(Pageable.class)))
                .thenAnswer(invocation -> new SliceImpl<Review>(List.of(), invocation.getArgument(2), false));

        reviewService.getReviewBySong(10L, "likes", null, true, 0, 20, null);
        reviewService.getReviewBySong(10L, "likes", new BigDecimal("4.5"), true, 0, 20, null);

        ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
        verify(reviewRepository).findWrittenSliceBySongIds(eq(List.of(10L)), pageable.capture());
        verify(reviewRepository).findWrittenSliceBySongIdsAndRatingHalf(eq(List.of(10L)), eq((byte) 9), any(Pageable.class));
        verify(reviewRepository, never()).findSliceBySongIdInAndDeletedAtIsNull(any(), any());
        verify(reviewRepository, never()).findSliceBySongIdInAndRatingHalfAndDeletedAtIsNull(any(), anyByte(), any());
        assertThat(pageable.getValue().getSort())
                .isEqualTo(Sort.by(Sort.Direction.DESC, "likeCount").and(Sort.by(Sort.Direction.DESC, "id")));
    }

    @Test
    void 별점_필터가_범위_밖이거나_반_단위가_아니면_조회하지_않고_400이다() {
        for (String invalid : List.of("0", "5.5", "3.3", "-1", "0.25")) {
            assertThatThrownBy(() -> reviewService.getReviewBySong(10L, "latest", new BigDecimal(invalid), false, 0,
                    20, null))
                    .isInstanceOf(BusinessException.class)
                    .hasMessage("별점은 0.5점 단위로 0.5~5.0 사이여야 합니다.")
                    .hasFieldOrPropertyWithValue("errorCode", ErrorCode.BAD_REQUEST);
            assertThatThrownBy(() -> reviewService.getReviewByAlbum(20L, "createdAt", new BigDecimal(invalid), false,
                    0, 10, null))
                    .isInstanceOf(BusinessException.class)
                    .hasFieldOrPropertyWithValue("errorCode", ErrorCode.BAD_REQUEST);
        }
        verify(reviewRepository, never()).findSliceBySongIdInAndRatingHalfAndDeletedAtIsNull(any(), anyByte(), any());
        verify(reviewRepository, never()).findSliceBySongIdInAndDeletedAtIsNull(any(), any());
    }

    private Review review(byte rating) {
        Review review = new Review();
        review.setSong(song);
        review.setRating(BigDecimal.valueOf(rating));
        return review;
    }
}
