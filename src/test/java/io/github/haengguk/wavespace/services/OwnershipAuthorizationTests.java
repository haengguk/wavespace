package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.FanartProperties;
import io.github.haengguk.wavespace.config.ReviewTrendingProperties;
import io.github.haengguk.wavespace.dto.PostCommentRequestDto;
import io.github.haengguk.wavespace.dto.PostRequestDto;
import io.github.haengguk.wavespace.dto.PostResponseDto;
import io.github.haengguk.wavespace.dto.ReviewResponseDto;
import io.github.haengguk.wavespace.dto.ReviewUpdateRequestDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ActivityRepository;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.ListenLaterRepository;
import io.github.haengguk.wavespace.repositories.ListenRepository;
import io.github.haengguk.wavespace.repositories.PostCommentLikeRepository;
import io.github.haengguk.wavespace.repositories.PostCommentRepository;
import io.github.haengguk.wavespace.repositories.PostLikeRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewBrowseRepository;
import io.github.haengguk.wavespace.repositories.ReviewLikeRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongLikeRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OwnershipAuthorizationTests {

    @Mock
    private ActivityRepository activityRepository;
    @Mock
    private PostRepository postRepository;
    @Mock
    private SongRepository songRepository;
    @Mock
    private TransactionTemplate transactionTemplate;
    @Mock
    private UserRepository userRepository;
    @Mock
    private PostLikeRepository postLikeRepository;
    @Mock
    private ReviewRepository reviewRepository;
    @Mock
    private ReviewLikeRepository reviewLikeRepository;
    @Mock
    private SongLikeRepository songLikeRepository;
    @Mock
    private ListenLaterRepository listenLaterRepository;
    @Mock
    private ListenRepository listenRepository;
    @Mock
    private PostCommentRepository postCommentRepository;
    @Mock
    private PostCommentLikeRepository postCommentLikeRepository;
    @Mock
    private SongService songService;

    private PostService postService;
    private ReviewService reviewService;
    private PostCommentService postCommentService;

    @BeforeEach
    void setUp() {
        postService = new PostService(postRepository, songService, postLikeRepository, userRepository, transactionTemplate,
                activityRepository, mock(NotificationService.class), mock(SongRepository.class), mock(FollowRepository.class),
                mock(AdminGuard.class), Clock.systemDefaultZone(), 30);
        reviewService = new ReviewService(reviewRepository, songService, reviewLikeRepository, transactionTemplate,
                userRepository, activityRepository,
                mock(AlbumService.class), mock(AlbumRepository.class), mock(NotificationService.class),
                mock(ListenService.class), mock(ReviewBrowseRepository.class), mock(ArtistRepository.class),
                mock(ItunesArtistResolver.class), Clock.systemDefaultZone(), new ReviewTrendingProperties(7, 2),
                new ArtistMediaResolver(new FanartProperties("", "", null, null, 0, null, null, null)),
                mock(ArtistDigTrackOnDemandService.class), mock(FollowRepository.class));
        postCommentService = new PostCommentService(postRepository, postCommentRepository, postCommentLikeRepository,
                userRepository, mock(NotificationService.class));
    }

    @Test
    void 다른_사용자는_게시글을_수정할_수_없다() {
        User owner = user(1L);
        User other = user(2L);
        Post post = post(10L, owner);
        when(postRepository.findByIdAndDeletedAtIsNull(10L)).thenReturn(Optional.of(post));

        PostRequestDto request = new PostRequestDto();
        request.setTitle("바꾸려는 제목");
        runTransactionCallbacks();
        assertThatThrownBy(() -> postService.updatePostById(10L, request, other.getId()))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.FORBIDDEN);

        assertThat(post.getTitle()).isNull();
    }

    @Test
    void 작성자는_게시글을_삭제할_수_있다() {
        User owner = user(1L);
        Post post = post(10L, owner);
        when(postRepository.findByIdAndDeletedAtIsNull(10L)).thenReturn(Optional.of(post));

        postService.deletePostById(10L, owner.getId());

        assertThat(post.getDeletedAt()).isNotNull();
    }

    @Test
    void 다른_사용자는_리뷰를_삭제할_수_없다() {
        User owner = user(1L);
        User other = user(2L);
        Review review = review(20L, owner);
        when(reviewRepository.findByIdAndDeletedAtIsNull(20L)).thenReturn(Optional.of(review));
        when(reviewRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(review));

        assertThatThrownBy(() -> reviewService.deleteReview(20L, other.getId()))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.FORBIDDEN);

        assertThat(review.getDeletedAt()).isNull();
    }

    @Test
    void 작성자는_리뷰를_수정할_수_있다() {
        User owner = user(1L);
        Review review = review(20L, owner);
        ReviewUpdateRequestDto request = new ReviewUpdateRequestDto();
        request.setRating(BigDecimal.valueOf(4));
        request.setComment("수정한 리뷰");
        when(reviewRepository.findByIdAndDeletedAtIsNull(20L)).thenReturn(Optional.of(review));
        when(reviewRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(review));

        ReviewResponseDto result = reviewService.updateReview(20L, request, owner.getId());

        assertThat(result.getRating()).isEqualByComparingTo("4");
        assertThat(result.getComment()).isEqualTo("수정한 리뷰");
        verify(songService).updateSongStats(30L);
    }

    @Test
    void 다른_사용자는_댓글을_삭제할_수_없다() {
        User owner = user(1L);
        User other = user(2L);
        Post post = post(10L, owner);
        PostComment comment = comment(40L, post, owner);
        when(postRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(post));
        when(postCommentRepository.findByIdAndDeletedAtIsNull(40L)).thenReturn(Optional.of(comment));

        assertThatThrownBy(() -> postCommentService.deleteComment(10L, 40L, other.getId()))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.FORBIDDEN);

        assertThat(comment.getDeletedAt()).isNull();
    }

    @Test
    void 작성자는_댓글을_수정할_수_있다() {
        User owner = user(1L);
        Post post = post(10L, owner);
        PostComment comment = comment(40L, post, owner);
        PostCommentRequestDto request = new PostCommentRequestDto();
        request.setComment("수정한 댓글");
        when(postRepository.existsByIdAndDeletedAtIsNull(10L)).thenReturn(true);
        when(postCommentRepository.findByIdAndDeletedAtIsNull(40L)).thenReturn(Optional.of(comment));

        postCommentService.updateComment(10L, 40L, request, owner.getId());

        assertThat(comment.getComment()).isEqualTo("수정한 댓글");
    }

    @Test
    void 작성자는_게시글_제목과_내용을_수정할_수_있다() {
        User owner = user(1L);
        Post post = post(10L, owner);
        PostRequestDto request = new PostRequestDto();
        request.setTitle("수정한 제목");
        request.setContent("수정한 내용");
        when(postRepository.findByIdAndDeletedAtIsNull(10L)).thenReturn(Optional.of(post));
        runTransactionCallbacks();

        PostResponseDto result = postService.updatePostById(10L, request, owner.getId());

        assertThat(result.getTitle()).isEqualTo("수정한 제목");
        assertThat(result.getContent()).isEqualTo("수정한 내용");
    }

    @Test
    void 다른_사용자는_게시글을_삭제할_수_없다() {
        User owner = user(1L);
        User other = user(2L);
        Post post = post(10L, owner);
        when(postRepository.findByIdAndDeletedAtIsNull(10L)).thenReturn(Optional.of(post));

        assertThatThrownBy(() -> postService.deletePostById(10L, other.getId()))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.FORBIDDEN);

        assertThat(post.getDeletedAt()).isNull();
    }

    @Test
    void 작성자는_리뷰를_삭제하고_곡_통계를_갱신한다() {
        User owner = user(1L);
        Review review = review(20L, owner);
        when(reviewRepository.findByIdAndDeletedAtIsNull(20L)).thenReturn(Optional.of(review));
        when(reviewRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(review));

        reviewService.deleteReview(20L, owner.getId());

        assertThat(review.getDeletedAt()).isNotNull();
        verify(songService).updateSongStats(30L);
    }

    @Test
    void 다른_사용자는_리뷰를_수정할_수_없다() {
        User owner = user(1L);
        User other = user(2L);
        Review review = review(20L, owner);
        when(reviewRepository.findByIdAndDeletedAtIsNull(20L)).thenReturn(Optional.of(review));
        when(reviewRepository.findByIdForUpdate(20L)).thenReturn(Optional.of(review));

        ReviewUpdateRequestDto request = new ReviewUpdateRequestDto();
        request.setRating(BigDecimal.valueOf(1));
        assertThatThrownBy(() -> reviewService.updateReview(20L, request, other.getId()))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.FORBIDDEN);

        assertThat(review.getRating()).isZero();
        verify(songService, never()).updateSongStats(any(Long.class));
    }

    @Test
    void 작성자는_댓글을_삭제하면_게시글_댓글수를_감소시킨다() {
        User owner = user(1L);
        Post post = post(10L, owner);
        post.increaseCommentCount();
        post.increaseCommentCount();
        PostComment comment = comment(40L, post, owner);
        when(postRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(post));
        when(postCommentRepository.findByIdAndDeletedAtIsNull(40L)).thenReturn(Optional.of(comment));

        postCommentService.deleteComment(10L, 40L, owner.getId());

        assertThat(post.getCommentCount()).isEqualTo(1);
        assertThat(comment.getDeletedAt()).isNotNull();
    }

    @Test
    void 다른_게시글의_댓글은_수정할_수_없다() {
        User owner = user(1L);
        Post post = post(10L, owner);
        PostComment comment = comment(40L, post, owner);
        PostCommentRequestDto request = new PostCommentRequestDto();
        request.setComment("다른 글에서 고친 댓글");
        when(postRepository.existsByIdAndDeletedAtIsNull(99L)).thenReturn(true);
        when(postCommentRepository.findByIdAndDeletedAtIsNull(40L)).thenReturn(Optional.of(comment));

        assertThatThrownBy(() -> postCommentService.updateComment(99L, 40L, request, owner.getId()))
                .isInstanceOf(BusinessException.class)
                .hasFieldOrPropertyWithValue("errorCode", ErrorCode.BAD_REQUEST);

        assertThat(comment.getComment()).isNull();
    }

    private void runTransactionCallbacks() {
        when(transactionTemplate.execute(any())).thenAnswer(invocation ->
                invocation.<TransactionCallback<?>>getArgument(0).doInTransaction(null));
    }

    private User user(Long id) {
        User user = new User();
        user.setId(id);
        return user;
    }

    private Post post(Long id, User user) {
        Post post = new Post();
        post.setId(id);
        post.setUser(user);
        return post;
    }

    private Review review(Long id, User user) {
        Song song = new Song();
        song.setId(30L);
        Review review = new Review();
        review.setId(id);
        review.setUser(user);
        review.setSong(song);
        return review;
    }

    private PostComment comment(Long id, Post post, User user) {
        PostComment comment = new PostComment();
        comment.setId(id);
        comment.setPost(post);
        comment.setUser(user);
        return comment;
    }
}
