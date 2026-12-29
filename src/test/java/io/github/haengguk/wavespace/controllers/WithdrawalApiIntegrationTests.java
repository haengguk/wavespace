package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Follow;
import io.github.haengguk.wavespace.models.Listen;
import io.github.haengguk.wavespace.models.ListenLater;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.PostComment;
import io.github.haengguk.wavespace.models.Review;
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
import io.github.haengguk.wavespace.services.PostCommentService;
import io.github.haengguk.wavespace.services.PostService;
import io.github.haengguk.wavespace.services.ReviewService;
import io.github.haengguk.wavespace.services.SongService;
import io.github.haengguk.wavespace.services.UserService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class WithdrawalApiIntegrationTests {

    private static final String PASSWORD = "right-password";
    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private SongService songService;
    @Autowired
    private ReviewService reviewService;
    @Autowired
    private PostService postService;
    @Autowired
    private UserService userService;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private PostCommentService postCommentService;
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
    private SongLikeRepository songLikeRepository;
    @Autowired
    private ReviewLikeRepository reviewLikeRepository;
    @Autowired
    private PostLikeRepository postLikeRepository;
    @Autowired
    private PostCommentLikeRepository postCommentLikeRepository;
    @Autowired
    private ListenLaterRepository listenLaterRepository;
    @Autowired
    private ListenRepository listenRepository;

    private User leaver;
    private User stayer;
    private Song song;
    private Review stayerReview;
    private Review deletedReview;
    private Post stayerPost;
    private PostComment stayerComment;

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("DELETE FROM user_preferred_genres");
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
        jdbcTemplate.update("DELETE FROM user_daily_visits");
        userRepository.deleteAllInBatch();

        leaver = saveUser("leaver_user");
        stayer = saveUser("stayer_user");

        song = new Song();
        song.setItunesTrackId(SEQUENCE.incrementAndGet());
        song.setTitle("탈퇴 테스트 곡");
        song.setArtist("테스트 아티스트");
        song = songRepository.save(song);

        stayerReview = saveReview(stayer, song, 4);
        deletedReview = saveReview(leaver, songRepository.save(otherSong()), 2);
        stayerPost = savePost(stayer);
        stayerComment = saveComment(stayerPost, stayer);

        // 두 사용자 좋아요 후 한 명 탈퇴 시 개수 1 유지 검증용 데이터
        for (User user : List.of(leaver, stayer)) {
            songService.toggleSongLike(song.getId(), user.getId());
            reviewService.toggleReviewLike(stayerReview.getId(), user.getId());
            postService.togglePostLike(stayerPost.getId(), user.getId());
            postCommentService.toggleCommentLike(stayerComment.getId(), user.getId());
        }
        listenLaterRepository.save(ListenLater.ofSong(leaver, song));
        listenRepository.save(Listen.ofSong(leaver, song, LocalDate.of(2026, 11, 30), false, LocalDateTime.now()));
        listenRepository.save(Listen.ofSong(stayer, song, LocalDate.of(2026, 11, 30), false, LocalDateTime.now()));
        // 작성자가 먼저 삭제한 리뷰에 남은 탈퇴자 좋아요 처리 검증용 데이터
        Review likedThenDeleted = saveReview(stayer, songRepository.save(otherSong()), 3);
        reviewService.toggleReviewLike(likedThenDeleted.getId(), leaver.getId());
        reviewService.deleteReview(likedThenDeleted.getId(), stayer.getId());
    }

    // 다른 테스트가 사용자 행을 일괄 삭제할 수 있도록 선호 장르 행을 남기지 않는다.
    @AfterEach
    void cleanUpGenres() {
        jdbcTemplate.update("DELETE FROM user_preferred_genres");
        jdbcTemplate.update("DELETE FROM email_tokens");
        jdbcTemplate.update("DELETE FROM user_daily_visits");
    }

    @Test
    void 비밀번호가_틀리면_400이고_아무것도_바뀌지_않는다() throws Exception {
        withdraw(leaver, "wrong-password")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("현재 비밀번호가 일치하지 않습니다."));

        User reloaded = userRepository.findById(leaver.getId()).orElseThrow();
        assertThat(reloaded.isWithdrawn()).isFalse();
        assertThat(reloaded.getUsername()).isEqualTo(leaver.getUsername());
        assertThat(songRepository.findById(song.getId()).orElseThrow().getLikeCount()).isEqualTo(2);
        assertThat(songLikeRepository.existsBySongIdAndUserId(song.getId(), leaver.getId())).isTrue();
    }

    @Test
    void 탈퇴하면_좋아요와_보관함이_사라지고_카운터가_줄어든다() throws Exception {
        withdraw(leaver, PASSWORD).andExpect(status().isNoContent());

        assertThat(songRepository.findById(song.getId()).orElseThrow().getLikeCount()).isEqualTo(1);
        assertThat(reviewRepository.findById(stayerReview.getId()).orElseThrow().getLikeCount()).isEqualTo(1);
        assertThat(postRepository.findById(stayerPost.getId()).orElseThrow().getLikeCount()).isEqualTo(1);
        assertThat(postCommentRepository.findById(stayerComment.getId()).orElseThrow().getLikeCount()).isEqualTo(1);

        assertThat(songLikeRepository.findSongIdsByUserId(leaver.getId())).isEmpty();
        assertThat(reviewLikeRepository.findReviewIdsByUserId(leaver.getId())).isEmpty();
        assertThat(postLikeRepository.findPostIdsByUserId(leaver.getId())).isEmpty();
        assertThat(postCommentLikeRepository.findCommentIdsByUserId(leaver.getId())).isEmpty();
        assertThat(listenLaterRepository.countByUserId(leaver.getId())).isZero();
        assertThat(listenRepository.countByUserId(leaver.getId())).isZero();
        // 다른 사용자의 들은 기록 유지
        assertThat(listenRepository.countByUserId(stayer.getId())).isEqualTo(1);
        // 다른 사용자의 좋아요 유지
        assertThat(songLikeRepository.existsBySongIdAndUserId(song.getId(), stayer.getId())).isTrue();
    }

    @Test
    void 탈퇴하면_서비스_이용_날짜가_본인_것만_사라진다() throws Exception {
        for (User user : List.of(leaver, stayer)) {
            for (int daysAgo : List.of(0, 40)) {
                jdbcTemplate.update("INSERT INTO user_daily_visits (visit_date, user_id) VALUES (?, ?)",
                        LocalDate.now().minusDays(daysAgo), user.getId());
            }
        }

        withdraw(leaver, PASSWORD).andExpect(status().isNoContent());

        assertThat(countVisits(leaver)).isZero();
        assertThat(countVisits(stayer)).isEqualTo(2);
    }

    @Test
    void 탈퇴하면_팔로우_관계가_양쪽_모두_사라진다() throws Exception {
        User bystander = saveUser("bystander-" + SEQUENCE.incrementAndGet());
        followRepository.save(new Follow(leaver, stayer));
        followRepository.save(new Follow(stayer, leaver));
        followRepository.save(new Follow(stayer, bystander));

        withdraw(leaver, PASSWORD).andExpect(status().isNoContent());

        assertThat(followRepository.findAll())
                .extracting(follow -> follow.getFollower().getId() + ">" + follow.getFollowee().getId())
                .containsExactly(stayer.getId() + ">" + bystander.getId());
    }

    @Test
    void 탈퇴한_사용자의_계정은_익명화되고_작성한_글은_남는다() throws Exception {
        userService.updatePreferredGenres(leaver.getId(), List.of("KPOP", "ROCK"));
        userService.updatePreferredGenres(stayer.getId(), List.of("JAZZ"));

        withdraw(leaver, PASSWORD).andExpect(status().isNoContent());

        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_preferred_genres WHERE user_id = ?", Integer.class, leaver.getId()))
                .isZero();
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM user_preferred_genres WHERE user_id = ?", Integer.class, stayer.getId()))
                .isEqualTo(1);
        User reloaded = userRepository.findById(leaver.getId()).orElseThrow();
        assertThat(reloaded.isWithdrawn()).isTrue();
        assertThat(reloaded.getUsername()).isEqualTo("deleted-" + leaver.getId());
        assertThat(reloaded.getLoginId()).isNull();
        assertThat(passwordEncoder.matches(PASSWORD, reloaded.getPassword())).isFalse();

        assertThat(reviewRepository.findById(deletedReview.getId()).orElseThrow().getDeletedAt()).isNull();
        mockMvc.perform(get("/api/songs/" + deletedReview.getSong().getId() + "/reviews"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].username").value("탈퇴한 사용자"));
    }

    @Test
    void 탈퇴한_사용자의_이전_토큰과_로그인은_거절된다() throws Exception {
        String oldToken = jwtUtil.createJwtToken(leaver.getId());
        withdraw(leaver, PASSWORD).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + oldToken))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(credentials(leaver.getUsername())))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 같은_아이디로_다시_가입해도_이전_토큰은_새_계정에_통하지_않는다() throws Exception {
        String oldToken = jwtUtil.createJwtToken(leaver.getId());
        String oldUsername = leaver.getUsername();
        withdraw(leaver, PASSWORD).andExpect(status().isNoContent());

        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","password":"%s","email":"reborn-%d@mail.test",
                                 "agreements":{"terms":true,"privacy":true,"age14":true}}
                                """.formatted(oldUsername, PASSWORD, System.nanoTime())))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/users/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + oldToken))
                .andExpect(status().isUnauthorized());
        User reborn = userRepository.findByUsername(oldUsername).orElseThrow();
        assertThat(reborn.getId()).isNotEqualTo(leaver.getId());
        assertThat(reborn.getLoginId()).isEqualTo(oldUsername);
        mockMvc.perform(get("/api/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(reborn.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(oldUsername));
    }

    @Test
    void 탈퇴가_동시에_두_번_들어와도_카운터는_한_번만_줄어든다() throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            List<Callable<Integer>> requests = new ArrayList<>();
            for (int index = 0; index < 2; index++) {
                requests.add(() -> withdraw(leaver, PASSWORD).andReturn().getResponse().getStatus());
            }
            List<Future<Integer>> futures = executor.invokeAll(requests);
            for (Future<Integer> future : futures) {
                assertThat(future.get(30, TimeUnit.SECONDS)).isIn(204, 401, 404);
            }
        } finally {
            executor.shutdownNow();
        }

        assertThat(songRepository.findById(song.getId()).orElseThrow().getLikeCount()).isEqualTo(1);
        assertThat(reviewRepository.findById(stayerReview.getId()).orElseThrow().getLikeCount()).isEqualTo(1);
        assertThat(postRepository.findById(stayerPost.getId()).orElseThrow().getLikeCount()).isEqualTo(1);
        assertThat(postCommentRepository.findById(stayerComment.getId()).orElseThrow().getLikeCount()).isEqualTo(1);
    }

    @Test
    void 탈퇴한_사용자의_글에_달린_댓글_목록에도_탈퇴_표시가_나온다() throws Exception {
        Post leaverPost = savePost(leaver);
        saveComment(leaverPost, leaver);
        withdraw(leaver, PASSWORD).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/board/" + leaverPost.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("탈퇴한 사용자"));
        mockMvc.perform(get("/api/board/" + leaverPost.getId() + "/comments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].username", not(hasItem(leaver.getUsername()))));
    }

    private ResultActions withdraw(User user, String currentPassword) throws Exception {
        return mockMvc.perform(post("/api/users/me/withdrawal")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(user.getId()))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"currentPassword":"%s"}
                        """.formatted(currentPassword)));
    }

    private int countVisits(User user) {
        return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM user_daily_visits WHERE user_id = ?",
                Integer.class, user.getId());
    }

    private String credentials(String username) {
        return """
                {"username":"%s","password":"%s"}
                """.formatted(username, PASSWORD);
    }

    private User saveUser(String username) {
        return userRepository.save(new User(username, passwordEncoder.encode(PASSWORD)));
    }

    private Song otherSong() {
        Song other = new Song();
        other.setItunesTrackId(SEQUENCE.incrementAndGet());
        other.setTitle("다른 곡");
        other.setArtist("테스트 아티스트");
        return other;
    }

    private Review saveReview(User author, Song target, int rating) {
        Review review = new Review();
        review.setUser(author);
        review.setSong(target);
        review.setRating(BigDecimal.valueOf(rating));
        review.setComment("리뷰");
        return reviewRepository.save(review);
    }

    private Post savePost(User author) {
        Post newPost = new Post();
        newPost.setTitle("게시글");
        newPost.setContent("내용");
        newPost.setUser(author);
        return postRepository.save(newPost);
    }

    private PostComment saveComment(Post target, User author) {
        PostComment comment = new PostComment();
        comment.setPost(target);
        comment.setUser(author);
        comment.setComment("댓글");
        return postCommentRepository.save(comment);
    }
}
