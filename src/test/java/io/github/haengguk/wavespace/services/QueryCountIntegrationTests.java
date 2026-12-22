package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.AdminUserFilter;
import io.github.haengguk.wavespace.dto.AdminUserSort;
import io.github.haengguk.wavespace.models.ListenLater;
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
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

// 목록 크기와 무관하게 쿼리 수가 일정해야 한다. 페이지 조회는 본문과 count 쿼리, 리스트 조회는 한 번이다.
@PostgreSqlIntegrationTest
class QueryCountIntegrationTests {

    private static final int ITEM_COUNT = 5;
    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());
    private static final Pageable PAGE = PageRequest.of(0, ITEM_COUNT);
    private static final BigDecimal THREE_STARS = BigDecimal.valueOf(3);

    @Autowired
    private EntityManagerFactory entityManagerFactory;
    @Autowired
    private ReviewService reviewService;
    @Autowired
    private PostService postService;
    @Autowired
    private PostCommentService postCommentService;
    @Autowired
    private UserService userService;
    @Autowired
    private MemberService memberService;
    @Autowired
    private AdminUserService adminUserService;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private NotificationRepository notificationRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ActivityRepository activityRepository;
    @Autowired
    private FollowRepository followRepository;
    @Autowired
    private PostRepository postRepository;
    @Autowired
    private PostCommentRepository postCommentRepository;
    @Autowired
    private ListenLaterRepository listenLaterRepository;
    @Autowired
    private ListenRepository listenRepository;
    @Autowired
    private ListenLaterService listenLaterService;
    @Autowired
    private SongLikeRepository songLikeRepository;
    @Autowired
    private PostCommentLikeRepository postCommentLikeRepository;
    @Autowired
    private ReviewLikeRepository reviewLikeRepository;
    @Autowired
    private PostLikeRepository postLikeRepository;

    private Statistics statistics;
    private User viewer;
    private Post post;
    private Song firstSong;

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

        viewer = userRepository.save(new User("query-viewer-" + SEQUENCE.incrementAndGet(), "password"));
        List<User> authors = new ArrayList<>();
        for (int index = 0; index < ITEM_COUNT; index++) {
            authors.add(userRepository.save(new User("query-author-" + SEQUENCE.incrementAndGet(), "password")));
        }

        for (int index = 0; index < ITEM_COUNT; index++) {
            User author = authors.get(index);
            Song song = songRepository.save(song("쿼리 수 테스트 곡 " + index));
            if (index == 0) {
                firstSong = song;
            }

            Review review = new Review();
            review.setSong(song);
            review.setUser(index == 0 ? viewer : author);
            review.setRating(BigDecimal.valueOf(4));
            review.setComment("리뷰");
            reviewRepository.save(review);

            Post saved = new Post();
            saved.setTitle("게시글 " + index);
            saved.setContent("내용");
            saved.setUser(viewer);
            saved.setSong(song);
            saved = postRepository.save(saved);
            if (index == 0) {
                post = saved;
            }

            PostComment comment = new PostComment();
            comment.setPost(post);
            comment.setUser(author);
            comment.setComment("댓글");
            postCommentRepository.save(comment);

            listenLaterRepository.save(ListenLater.ofSong(viewer, song));
            songLikeRepository.save(new SongLike(viewer, song));
        }

        // 같은 곡에 다른 작성자의 리뷰를 더 달아 곡별 리뷰 목록에서 작성자가 서로 다르게 한다.
        for (int index = 1; index < ITEM_COUNT; index++) {
            Review review = new Review();
            review.setSong(firstSong);
            review.setUser(authors.get(index));
            review.setRating(BigDecimal.valueOf(3));
            review.setComment("같은 곡 리뷰");
            reviewRepository.save(review);
        }

        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);
    }

    @AfterEach
    void tearDown() {
        statistics.setStatisticsEnabled(false);
    }

    @Test
    void 전체_리뷰_목록은_작성자와_곡을_함께_조회한다() {
        // 목록 쿼리 2회 + 로그인 사용자의 좋아요 여부 1회, 비로그인은 추가 쿼리 없음
        assertQueryCount(3, () -> reviewService.getAllReviews(PAGE, viewer.getId()));
        assertQueryCount(2, () -> reviewService.getAllReviews(PAGE, null));
    }

    @Test
    void 곡별_리뷰_목록은_작성자와_곡을_함께_조회한다() {
        assertQueryCount(3, () -> reviewService.getReviewBySongId(firstSong.getId(), PAGE, viewer.getId()));
        assertQueryCount(2, () -> reviewService.getReviewBySongId(firstSong.getId(), PAGE, null));
        // 곡 상세 리뷰 탭은 count 쿼리 없이 본문 1회, 로그인 사용자는 좋아요 여부 1회 추가
        assertQueryCount(2, () -> reviewService.getReviewBySong(firstSong.getId(), "likes", null, false, 0,
                ITEM_COUNT, viewer.getId()));
        assertQueryCount(1, () -> reviewService.getReviewBySong(firstSong.getId(), "likes", null, false, 0,
                ITEM_COUNT, null));
        assertQueryCount(1, () -> reviewService.getReviewBySong(firstSong.getId(), "latest", null, false, 0, 2,
                null));
        // 별점 필터도 같은 방식. 다음 페이지가 남은 경우(3점 리뷰가 크기보다 많음)에도 count 쿼리 없음
        assertQueryCount(2, () -> reviewService.getReviewBySong(firstSong.getId(), "latest", THREE_STARS, false, 0,
                2, viewer.getId()));
        assertQueryCount(1, () -> reviewService.getReviewBySong(firstSong.getId(), "likes", THREE_STARS, false, 0,
                2, null));
        // 글 있는 리뷰만 받아도 count 쿼리 없음
        assertQueryCount(1, () -> reviewService.getReviewBySong(firstSong.getId(), "latest", null, true, 0, 2,
                null));
        assertQueryCount(1, () -> reviewService.getReviewBySong(firstSong.getId(), "likes", THREE_STARS, true, 0,
                2, null));
    }

    @Test
    void 내_리뷰_목록은_작성자와_곡을_함께_조회한다() {
        // 리뷰 목록 1회 + 좋아요 여부 1회
        assertQueryCount(2, () -> userService.getMyReviews(viewer.getId(), false));
        assertQueryCount(2, () -> userService.getMyReviews(viewer.getId(), true));
    }

    @Test
    void 게시글_목록은_작성자와_곡을_함께_조회한다() {
        assertQueryCount(3, () -> postService.getAllPosts(PAGE, false, viewer.getId()));
        assertQueryCount(2, () -> postService.getAllPosts(PAGE, false, null));
    }

    @Test
    void 게시글_상세는_로그인한_다른_회원에게만_팔로우_여부를_더_조회한다() {
        User other = userRepository.save(new User("query-other-" + SEQUENCE.incrementAndGet(), "password"));
        // 게시글 + 작성자 + 곡 + 좋아요 여부 + 팔로우 여부. 작성자 본인은 팔로우 여부, 비로그인은 좋아요 여부까지 생략
        assertQueryCount(5, () -> postService.getPostResponseDtoById(post.getId(), other.getId()));
        assertQueryCount(4, () -> postService.getPostResponseDtoById(post.getId(), viewer.getId()));
        assertQueryCount(3, () -> postService.getPostResponseDtoById(post.getId(), null));
    }

    @Test
    void 내_게시글_목록은_곡을_함께_조회한다() {
        assertQueryCount(1, () -> userService.getMyPosts(viewer.getId()));
    }

    @Test
    void 댓글_목록은_작성자를_함께_조회한다() {
        // 게시글 존재 확인 1회 + 댓글 본문 + count, 로그인 사용자는 좋아요 여부 1회 추가
        assertQueryCount(4, () -> postCommentService.getCommentsByPostId(post.getId(), PAGE, viewer.getId()));
        assertQueryCount(3, () -> postCommentService.getCommentsByPostId(post.getId(), PAGE, null));
    }

    @Test
    void 나중에_듣기와_좋아요_곡_목록은_곡을_함께_조회한다() {
        // 사용자 확인 1회 + 목록 1회(한 페이지에 다 담겨 count 쿼리 생략)
        assertQueryCount(2, () -> listenLaterService.getListenLater(viewer.getId(), 0, 20));
        assertQueryCount(1, () -> userService.getMyLikedSongs(viewer.getId()));
    }

    @Test
    void 회원_목록은_리뷰_수_팔로워_수_장르를_종류별로_한_번씩_조회한다() {
        // 목록 + count + 회원 + 리뷰 수 + 팔로워 수 + 장르, 로그인 사용자는 팔로우 여부 1회 추가
        assertQueryCount(7, () -> memberService.getMembers("new", "query-", 0, 2, viewer.getId(), "203.0.113.70"));
        assertQueryCount(6, () -> memberService.getMembers("active", "query-", 0, 2, null, "203.0.113.71"));
        // 검색은 앞부분 일치로 다 채우면 포함 검색 생략
        assertQueryCount(5, () -> memberService.search("query-", 2, null, "203.0.113.72"));
    }

    @Test
    void 관리자_회원_목록은_방문_평가_글_신고_수를_종류별로_한_번씩_조회한다() {
        jdbcTemplate.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", viewer.getId());
        // 관리자 확인 + 목록 + count + 방문 기록 시작일 + 마지막 방문 + 최근 30일 방문한 날 + 평가 수 + 글 수 + 받은 신고 수
        assertQueryCount(9, () -> adminUserService.list(viewer.getId(), "query-", AdminUserFilter.ALL,
                AdminUserSort.REPORTS, 0, 2));
        assertQueryCount(9, () -> adminUserService.list(viewer.getId(), "query-", AdminUserFilter.ACTIVE,
                AdminUserSort.LAST_VISIT, 0, 4));
    }

    private void assertQueryCount(long expected, Runnable action) {
        statistics.clear();
        action.run();
        assertThat(statistics.getPrepareStatementCount()).isEqualTo(expected);
    }

    private Song song(String title) {
        Song song = new Song();
        song.setItunesTrackId(SEQUENCE.incrementAndGet());
        song.setTitle(title);
        song.setArtist("테스트 아티스트");
        return song;
    }
}
