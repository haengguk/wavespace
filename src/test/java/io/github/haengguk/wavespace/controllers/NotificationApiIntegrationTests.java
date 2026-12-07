package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.NotificationInboxService;
import io.github.haengguk.wavespace.services.NotificationService;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.services.ReviewService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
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
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class NotificationApiIntegrationTests {

    private static final String PASSWORD = "right-password";
    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ReviewService reviewService;
    @Autowired
    private NotificationService notificationService;
    @Autowired
    private NotificationInboxService notificationInboxService;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private EntityManagerFactory entityManagerFactory;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User owner;
    private User fan;
    private User other;
    private Statistics statistics;

    @BeforeEach
    void setUp() {
        clearData();
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        owner = newUser("noti-owner");
        fan = newUser("noti-fan");
        other = newUser("noti-other");
        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
    }

    // 다른 테스트의 사용자 일괄 삭제가 FK에 막히지 않도록 알림과 리스트 관련 행 정리
    @AfterEach
    void tearDown() {
        statistics.setStatisticsEnabled(false);
        clearData();
    }

    @Test
    void 팔로우와_좋아요와_댓글마다_유형에_맞는_알림이_생기고_목록에_대상_요약이_담긴다() throws Exception {
        long trackId = SEQUENCE.incrementAndGet();
        long reviewId = createReview(owner, trackId);
        long postId = createPost(owner, "내 글 제목");
        long listId = createList(owner, "내 리스트 제목");
        addItem(owner, listId, SEQUENCE.incrementAndGet());

        authorized(put("/api/users/" + owner.getId() + "/follow"), fan, null)
                .andExpect(status().isNoContent());
        authorized(post("/api/reviews/" + reviewId + "/like"), fan, null).andExpect(status().isOk());
        authorized(post("/api/board/" + postId + "/like"), fan, null).andExpect(status().isOk());
        authorized(post("/api/lists/" + listId + "/like"), fan, null).andExpect(status().isOk());
        long postCommentId = createComment("/api/board/" + postId + "/comments", fan, "글에 남긴 댓글");
        long listCommentId = createComment("/api/lists/" + listId + "/comments", fan, "리스트에 남긴 댓글");

        authorized(get("/api/notifications"), owner, null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(6)))
                .andExpect(jsonPath("$.nextCursor").doesNotExist())
                .andExpect(jsonPath("$.items[0].type").value("LIST_COMMENT"))
                .andExpect(jsonPath("$.items[0].actor.id").value(fan.getId()))
                .andExpect(jsonPath("$.items[0].actor.username").value(fan.getUsername()))
                .andExpect(jsonPath("$.items[0].read").value(false))
                .andExpect(jsonPath("$.items[0].target.id").value(listId))
                .andExpect(jsonPath("$.items[0].target.title").value("내 리스트 제목"))
                .andExpect(jsonPath("$.items[0].comment.id").value(listCommentId))
                .andExpect(jsonPath("$.items[0].comment.preview").value("리스트에 남긴 댓글"))
                .andExpect(jsonPath("$.items[1].type").value("POST_COMMENT"))
                .andExpect(jsonPath("$.items[1].target.id").value(postId))
                .andExpect(jsonPath("$.items[1].target.title").value("내 글 제목"))
                .andExpect(jsonPath("$.items[1].comment.id").value(postCommentId))
                .andExpect(jsonPath("$.items[1].comment.preview").value("글에 남긴 댓글"))
                .andExpect(jsonPath("$.items[2].type").value("LIST_LIKE"))
                .andExpect(jsonPath("$.items[2].target.id").value(listId))
                .andExpect(jsonPath("$.items[2].comment").doesNotExist())
                .andExpect(jsonPath("$.items[3].type").value("POST_LIKE"))
                .andExpect(jsonPath("$.items[3].target.id").value(postId))
                .andExpect(jsonPath("$.items[4].type").value("REVIEW_LIKE"))
                .andExpect(jsonPath("$.items[4].target.id").value(reviewId))
                .andExpect(jsonPath("$.items[4].target.title").value("Test Song " + trackId))
                .andExpect(jsonPath("$.items[4].target.targetType").value("SONG"))
                .andExpect(jsonPath("$.items[4].target.itunesId").value(trackId))
                .andExpect(jsonPath("$.items[5].type").value("FOLLOW"))
                .andExpect(jsonPath("$.items[5].actor.id").value(fan.getId()))
                .andExpect(jsonPath("$.items[5].target").doesNotExist())
                .andExpect(jsonPath("$.items[5].comment").doesNotExist());
    }

    @Test
    void 댓글_알림의_미리보기는_앞_80자만_담는다() throws Exception {
        long postId = createPost(owner, "긴 댓글 글");
        createComment("/api/board/" + postId + "/comments", fan, "가".repeat(120));

        authorized(get("/api/notifications"), owner, null)
                .andExpect(jsonPath("$.items[0].comment.preview").value("가".repeat(80)));
    }

    @Test
    void 자기_자신의_행동에는_알림이_생기지_않는다() throws Exception {
        long reviewId = createReview(owner, SEQUENCE.incrementAndGet());
        long postId = createPost(owner, "내 글");
        long listId = createList(owner, "내 리스트");
        addItem(owner, listId, SEQUENCE.incrementAndGet());

        authorized(post("/api/reviews/" + reviewId + "/like"), owner, null).andExpect(status().isOk());
        authorized(post("/api/board/" + postId + "/like"), owner, null).andExpect(status().isOk());
        authorized(post("/api/lists/" + listId + "/like"), owner, null).andExpect(status().isOk());
        createComment("/api/board/" + postId + "/comments", owner, "내가 쓴 댓글");
        createComment("/api/lists/" + listId + "/comments", owner, "내가 쓴 리스트 댓글");
        authorized(put("/api/users/" + owner.getId() + "/follow"), owner, null)
                .andExpect(status().isBadRequest());

        assertThat(notificationCount()).isZero();
    }

    @Test
    void 댓글_좋아요는_알림을_만들지_않는다() throws Exception {
        long postId = createPost(owner, "댓글 좋아요 글");
        long commentId = createComment("/api/board/" + postId + "/comments", owner, "내 댓글");

        authorized(post("/api/board/" + postId + "/comments/" + commentId + "/like"), fan, null)
                .andExpect(status().isOk());

        assertThat(notificationCount()).isZero();
    }

    @Test
    void 좋아요를_안_읽은_채_취소하면_알림이_사라지고_다시_누르면_새로_생긴다() throws Exception {
        long reviewId = createReview(owner, SEQUENCE.incrementAndGet());
        long postId = createPost(owner, "글");
        long listId = createList(owner, "리스트");
        addItem(owner, listId, SEQUENCE.incrementAndGet());

        for (String path : List.of("/api/reviews/" + reviewId + "/like", "/api/board/" + postId + "/like",
                "/api/lists/" + listId + "/like")) {
            authorized(post(path), fan, null).andExpect(status().isOk());
        }
        assertThat(notificationCount()).isEqualTo(3);

        for (String path : List.of("/api/reviews/" + reviewId + "/like", "/api/board/" + postId + "/like",
                "/api/lists/" + listId + "/like")) {
            authorized(post(path), fan, null).andExpect(status().isOk());
        }
        assertThat(notificationCount()).isZero();

        authorized(post("/api/reviews/" + reviewId + "/like"), fan, null).andExpect(status().isOk());
        assertThat(notificationCount()).isEqualTo(1);
    }

    @Test
    void 이미_읽은_좋아요_알림은_취소해도_남고_다시_눌러도_새로_생기지_않는다() throws Exception {
        long reviewId = createReview(owner, SEQUENCE.incrementAndGet());
        String like = "/api/reviews/" + reviewId + "/like";

        authorized(post(like), fan, null).andExpect(status().isOk());
        authorized(post("/api/notifications/read-all"), owner, null).andExpect(status().isNoContent());
        authorized(post(like), fan, null).andExpect(status().isOk());
        assertThat(notificationCount()).isEqualTo(1);

        authorized(post(like), fan, null).andExpect(status().isOk());
        assertThat(notificationCount()).isEqualTo(1);
        authorized(get("/api/notifications/unread-count"), owner, null).andExpect(jsonPath("$.count").value(0));
        authorized(get("/api/notifications"), owner, null)
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].read").value(true));
    }

    @Test
    void 안_읽은_팔로우는_언팔로우하면_사라지고_읽은_팔로우는_남아_재팔로우해도_중복되지_않는다() throws Exception {
        String follow = "/api/users/" + owner.getId() + "/follow";

        authorized(put(follow), fan, null).andExpect(status().isNoContent());
        authorized(put(follow), fan, null).andExpect(status().isNoContent());
        assertThat(notificationCount()).isEqualTo(1);

        authorized(delete(follow), fan, null).andExpect(status().isNoContent());
        assertThat(notificationCount()).isZero();

        authorized(put(follow), fan, null).andExpect(status().isNoContent());
        authorized(post("/api/notifications/read-all"), owner, null).andExpect(status().isNoContent());
        authorized(delete(follow), fan, null).andExpect(status().isNoContent());
        authorized(put(follow), fan, null).andExpect(status().isNoContent());

        assertThat(notificationCount()).isEqualTo(1);
        authorized(get("/api/notifications/unread-count"), owner, null).andExpect(jsonPath("$.count").value(0));
    }

    @Test
    void 같은_알림을_두_번_만들려_해도_한_건만_저장된다() {
        long reviewId = createReviewDirectly(owner);

        transactionTemplate.executeWithoutResult(status -> {
            notificationService.notifyFollow(fan.getId(), owner.getId());
            notificationService.notifyFollow(fan.getId(), owner.getId());
            notificationService.notifyReviewLike(reviewRepository.findById(reviewId).orElseThrow(), fan.getId());
            notificationService.notifyReviewLike(reviewRepository.findById(reviewId).orElseThrow(), fan.getId());
        });

        assertThat(notificationCount("type = 'FOLLOW'")).isEqualTo(1);
        assertThat(notificationCount("type = 'REVIEW_LIKE'")).isEqualTo(1);
    }

    @Test
    void 중복_알림을_만들어도_바깥_트랜잭션은_중단되지_않는다() {
        long reviewId = createReviewDirectly(owner);

        // 충돌을 무시하지 않으면 PostgreSQL이 트랜잭션을 중단시켜 뒤따르는 문장이 실패
        transactionTemplate.executeWithoutResult(status -> {
            notificationService.notifyReviewLike(reviewRepository.findById(reviewId).orElseThrow(), fan.getId());
            notificationService.notifyReviewLike(reviewRepository.findById(reviewId).orElseThrow(), fan.getId());
            notificationService.notifyFollow(fan.getId(), owner.getId());
        });

        assertThat(notificationCount()).isEqualTo(2);
    }

    @Test
    void 알림은_호출한_쪽의_트랜잭션에_묶여_롤백되면_함께_사라진다() {
        assertThatThrownBy(() -> transactionTemplate.executeWithoutResult(status -> {
            notificationService.notifyFollow(fan.getId(), owner.getId());
            throw new IllegalStateException("행동 실패");
        })).isInstanceOf(IllegalStateException.class);

        assertThat(notificationCount()).isZero();
    }

    @Test
    void 여러_사용자가_동시에_좋아요해도_알림이_하나씩_만들어진다() throws Exception {
        long reviewId = createReview(owner, SEQUENCE.incrementAndGet());
        int likers = 10;
        List<User> users = new ArrayList<>();
        for (int index = 0; index < likers; index++) {
            users.add(newUser("noti-liker"));
        }

        ExecutorService executor = Executors.newFixedThreadPool(likers);
        try {
            List<Future<?>> futures = new ArrayList<>();
            for (User user : users) {
                Callable<Void> task = () -> {
                    reviewService.toggleReviewLike(reviewId, user.getId());
                    return null;
                };
                futures.add(executor.submit(task));
            }
            for (Future<?> future : futures) {
                future.get(30, TimeUnit.SECONDS);
            }
        } finally {
            executor.shutdownNow();
        }

        assertThat(notificationCount()).isEqualTo(likers);
        assertThat(reviewRepository.findById(reviewId).orElseThrow().getLikeCount()).isEqualTo(likers);
    }

    @Test
    void 댓글을_지우면_그_댓글의_알림만_읽음_여부와_상관없이_사라진다() throws Exception {
        long postId = createPost(owner, "댓글 삭제 글");
        long listId = createList(owner, "댓글 삭제 리스트");
        addItem(owner, listId, SEQUENCE.incrementAndGet());
        long postComment = createComment("/api/board/" + postId + "/comments", fan, "지울 글 댓글");
        long keptPostComment = createComment("/api/board/" + postId + "/comments", other, "남길 글 댓글");
        long listComment = createComment("/api/lists/" + listId + "/comments", fan, "지울 리스트 댓글");
        authorized(post("/api/notifications/read-all"), owner, null).andExpect(status().isNoContent());
        assertThat(notificationCount()).isEqualTo(3);

        authorized(delete("/api/board/" + postId + "/comments/" + postComment), fan, null)
                .andExpect(status().isNoContent());
        assertThat(notificationCount("type = 'POST_COMMENT'")).isEqualTo(1);
        assertThat(notificationCount("comment_id = " + keptPostComment)).isEqualTo(1);

        authorized(delete("/api/lists/" + listId + "/comments/" + listComment), fan, null)
                .andExpect(status().isNoContent());
        assertThat(notificationCount("type = 'LIST_COMMENT'")).isZero();
        authorized(get("/api/notifications"), owner, null).andExpect(jsonPath("$.items", hasSize(1)));
    }

    @Test
    void 글_댓글과_리스트_댓글의_번호가_같아도_다른_쪽_알림은_지워지지_않는다() throws Exception {
        long postId = createPost(owner, "번호 겹침 글");
        long listId = createList(owner, "번호 겹침 리스트");
        addItem(owner, listId, SEQUENCE.incrementAndGet());
        long postComment = createComment("/api/board/" + postId + "/comments", fan, "글 댓글");
        createComment("/api/lists/" + listId + "/comments", fan, "리스트 댓글");
        // 두 테이블의 id가 우연히 같아도 유형까지 일치해야 지워짐을 확인하려고 같은 comment_id로 맞춤
        jdbcTemplate.update("update notifications set comment_id = ? where type = 'LIST_COMMENT'", postComment);

        authorized(delete("/api/board/" + postId + "/comments/" + postComment), fan, null)
                .andExpect(status().isNoContent());

        assertThat(notificationCount("type = 'LIST_COMMENT'")).isEqualTo(1);
        assertThat(notificationCount("type = 'POST_COMMENT'")).isZero();
    }

    @Test
    void 탈퇴하면_받은_알림과_보낸_알림이_모두_지워지고_이후_알림도_만들어지지_않는다() throws Exception {
        User leaver = userRepository.save(new User("noti-leaver-" + SEQUENCE.incrementAndGet(),
                passwordEncoder.encode(PASSWORD)));
        long leaverReview = createReview(leaver, SEQUENCE.incrementAndGet());
        long ownerReview = createReview(owner, SEQUENCE.incrementAndGet());
        // leaver가 받은 알림 2건, 보낸 알림 2건, 제3자 사이의 알림 1건
        authorized(post("/api/reviews/" + leaverReview + "/like"), fan, null).andExpect(status().isOk());
        authorized(put("/api/users/" + leaver.getId() + "/follow"), other, null)
                .andExpect(status().isNoContent());
        authorized(post("/api/reviews/" + ownerReview + "/like"), leaver, null).andExpect(status().isOk());
        authorized(put("/api/users/" + owner.getId() + "/follow"), leaver, null)
                .andExpect(status().isNoContent());
        authorized(put("/api/users/" + owner.getId() + "/follow"), fan, null)
                .andExpect(status().isNoContent());
        assertThat(notificationCount()).isEqualTo(5);

        authorized(post("/api/users/me/withdrawal"), leaver, "{\"currentPassword\":\"" + PASSWORD + "\"}")
                .andExpect(status().isNoContent());

        assertThat(notificationCount("recipient_id = " + leaver.getId() + " or actor_id = " + leaver.getId()))
                .isZero();
        assertThat(notificationCount()).isEqualTo(1);

        // 리뷰는 남으므로 탈퇴한 작성자의 리뷰를 좋아해도 알림은 만들지 않음
        authorized(post("/api/reviews/" + leaverReview + "/like"), other, null).andExpect(status().isOk());
        assertThat(notificationCount()).isEqualTo(1);
    }

    @Test
    void 모두_읽음_처리하면_안_읽은_수가_0이_되고_다른_사용자의_알림은_그대로다() throws Exception {
        authorized(put("/api/users/" + owner.getId() + "/follow"), fan, null)
                .andExpect(status().isNoContent());
        authorized(put("/api/users/" + owner.getId() + "/follow"), other, null)
                .andExpect(status().isNoContent());
        authorized(put("/api/users/" + other.getId() + "/follow"), fan, null)
                .andExpect(status().isNoContent());

        authorized(get("/api/notifications/unread-count"), owner, null).andExpect(jsonPath("$.count").value(2));
        authorized(get("/api/notifications/unread-count"), other, null).andExpect(jsonPath("$.count").value(1));

        authorized(post("/api/notifications/read-all"), owner, null).andExpect(status().isNoContent());

        authorized(get("/api/notifications/unread-count"), owner, null).andExpect(jsonPath("$.count").value(0));
        authorized(get("/api/notifications/unread-count"), other, null).andExpect(jsonPath("$.count").value(1));
        authorized(get("/api/notifications"), owner, null)
                .andExpect(jsonPath("$.items[0].read").value(true))
                .andExpect(jsonPath("$.items[1].read").value(true));

        User late = newUser("noti-late");
        authorized(put("/api/users/" + owner.getId() + "/follow"), late, null)
                .andExpect(status().isNoContent());
        authorized(get("/api/notifications/unread-count"), owner, null).andExpect(jsonPath("$.count").value(1));
        authorized(get("/api/notifications"), owner, null)
                .andExpect(jsonPath("$.items[0].read").value(false))
                .andExpect(jsonPath("$.items[1].read").value(true));
    }

    @Test
    void 알림은_받은_본인에게만_보이고_비로그인은_401이다() throws Exception {
        authorized(put("/api/users/" + owner.getId() + "/follow"), fan, null)
                .andExpect(status().isNoContent());

        authorized(get("/api/notifications"), other, null).andExpect(jsonPath("$.items", hasSize(0)));
        authorized(get("/api/notifications"), fan, null).andExpect(jsonPath("$.items", hasSize(0)));
        for (MockHttpServletRequestBuilder request : List.of(get("/api/notifications"),
                get("/api/notifications/unread-count"), post("/api/notifications/read-all"))) {
            mockMvc.perform(request)
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        }
    }

    @Test
    void 삭제된_대상의_알림은_목록과_안_읽은_수에서_빠지고_페이지는_계속_채워진다() throws Exception {
        long deletedReview = createReview(owner, SEQUENCE.incrementAndGet());
        long deletedPost = createPost(owner, "지워질 글");
        long deletedList = createList(owner, "지워질 리스트");
        addItem(owner, deletedList, SEQUENCE.incrementAndGet());
        long commentedPost = createPost(owner, "댓글이 달린 글");
        long keptPost = createPost(owner, "남는 글");
        // 오래된 것부터: 리뷰 좋아요, 글 좋아요, 리스트 좋아요, 글 댓글(지워질 글), 남는 글 좋아요, 팔로우
        authorized(post("/api/reviews/" + deletedReview + "/like"), fan, null).andExpect(status().isOk());
        authorized(post("/api/board/" + deletedPost + "/like"), fan, null).andExpect(status().isOk());
        authorized(post("/api/lists/" + deletedList + "/like"), fan, null).andExpect(status().isOk());
        createComment("/api/board/" + commentedPost + "/comments", fan, "곧 사라질 글의 댓글");
        authorized(post("/api/board/" + keptPost + "/like"), fan, null).andExpect(status().isOk());
        authorized(put("/api/users/" + owner.getId() + "/follow"), fan, null)
                .andExpect(status().isNoContent());
        authorized(get("/api/notifications/unread-count"), owner, null).andExpect(jsonPath("$.count").value(6));

        authorized(delete("/api/reviews/" + deletedReview), owner, null).andExpect(status().isNoContent());
        authorized(delete("/api/board/" + deletedPost), owner, null).andExpect(status().isNoContent());
        authorized(delete("/api/lists/" + deletedList), owner, null).andExpect(status().isNoContent());
        authorized(delete("/api/board/" + commentedPost), owner, null).andExpect(status().isNoContent());

        authorized(get("/api/notifications/unread-count"), owner, null).andExpect(jsonPath("$.count").value(2));
        // 보이는 알림은 2건(남는 글 좋아요, 팔로우)이므로 한 페이지에 모두 담기고 빈 쪽이 끼지 않음
        authorized(get("/api/notifications").param("size", "2"), owner, null)
                .andExpect(jsonPath("$.items", hasSize(2)))
                .andExpect(jsonPath("$.items[0].type").value("FOLLOW"))
                .andExpect(jsonPath("$.items[1].type").value("POST_LIKE"))
                .andExpect(jsonPath("$.items[1].target.id").value(keptPost))
                .andExpect(jsonPath("$.nextCursor").doesNotExist());
        // 행 자체는 지우지 않고 읽을 때만 거름
        assertThat(notificationCount()).isEqualTo(6);
    }

    @Test
    void 커서로_페이지를_나눠도_겹치거나_빠지지_않고_크기는_상한을_넘지_않는다() throws Exception {
        for (int index = 0; index < 5; index++) {
            User follower = newUser("noti-follower");
            authorized(put("/api/users/" + owner.getId() + "/follow"), follower, null)
                    .andExpect(status().isNoContent());
        }
        List<Long> all = jdbcTemplate.queryForList(
                "select id from notifications where recipient_id = ? order by id desc", Long.class, owner.getId());
        assertThat(all).hasSize(5);

        List<Long> collected = new ArrayList<>();
        Long cursor = null;
        List<Integer> pageSizes = new ArrayList<>();
        do {
            MockHttpServletRequestBuilder request = get("/api/notifications").param("size", "2");
            if (cursor != null) {
                request.param("cursor", String.valueOf(cursor));
            }
            JsonNode page = readJson(authorized(request, owner, null).andExpect(status().isOk()));
            pageSizes.add(page.get("items").size());
            page.get("items").forEach(item -> collected.add(item.get("id").asLong()));
            cursor = page.get("nextCursor").isNull() ? null : page.get("nextCursor").asLong();
        } while (cursor != null);

        assertThat(pageSizes).containsExactly(2, 2, 1);
        assertThat(collected).isEqualTo(all);

        authorized(get("/api/notifications").param("size", "0"), owner, null)
                .andExpect(jsonPath("$.items", hasSize(5)));
        authorized(get("/api/notifications").param("size", "100000"), owner, null)
                .andExpect(jsonPath("$.items", hasSize(5)));
    }

    @Test
    void 목록_조회의_쿼리_수는_알림_수와_상관없이_일정하다() throws Exception {
        authorized(put("/api/users/" + owner.getId() + "/follow"), fan, null)
                .andExpect(status().isNoContent());
        for (int round = 0; round < 5; round++) {
            long review = createReview(owner, SEQUENCE.incrementAndGet());
            long postId = createPost(owner, "글 " + round);
            long listId = createList(owner, "리스트 " + round);
            addItem(owner, listId, SEQUENCE.incrementAndGet());
            authorized(post("/api/reviews/" + review + "/like"), fan, null).andExpect(status().isOk());
            authorized(post("/api/board/" + postId + "/like"), fan, null).andExpect(status().isOk());
            authorized(post("/api/lists/" + listId + "/like"), fan, null).andExpect(status().isOk());
            createComment("/api/board/" + postId + "/comments", fan, "글 댓글 " + round);
            createComment("/api/lists/" + listId + "/comments", fan, "리스트 댓글 " + round);
        }
        statistics.setStatisticsEnabled(true);

        long small = countQueries(() -> notificationInboxService.getNotifications(owner.getId(), null, 5));
        long large = countQueries(() -> notificationInboxService.getNotifications(owner.getId(), null, 26));

        // 알림 1회 + 리뷰·글·리스트·글 댓글·리스트 댓글 각 1회
        assertThat(small).isEqualTo(6);
        assertThat(large).isEqualTo(small);
        long unread = countQueries(() -> notificationInboxService.countUnread(owner.getId()));
        assertThat(unread).isEqualTo(1);
    }

    @Test
    void 유형과_대상_조합이_틀린_행과_자기_자신_행과_중복_행은_DB가_거부한다() {
        long review = createReviewDirectly(owner);
        LocalDateTime now = LocalDateTime.now();
        String insert = "insert into notifications (recipient_id, actor_id, type, target_id, comment_id, created_at) "
                + "values (?, ?, ?, ?, ?, ?)";
        Timestamp at = Timestamp.valueOf(now);

        assertThatThrownBy(() -> jdbcTemplate.update(insert, owner.getId(), fan.getId(), "FOLLOW", review, null, at))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(insert, owner.getId(), fan.getId(), "REVIEW_LIKE", null, null, at))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(insert, owner.getId(), fan.getId(), "REVIEW_LIKE", review, 1L, at))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(insert, owner.getId(), fan.getId(), "POST_COMMENT", review, null, at))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(insert, owner.getId(), fan.getId(), "UNKNOWN", review, null, at))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update(insert, owner.getId(), owner.getId(), "FOLLOW", null, null, at))
                .isInstanceOf(DataIntegrityViolationException.class);

        jdbcTemplate.update(insert, owner.getId(), fan.getId(), "REVIEW_LIKE", review, null, at);
        assertThatThrownBy(() -> jdbcTemplate.update(insert, owner.getId(), fan.getId(), "REVIEW_LIKE", review, null, at))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbcTemplate.update(insert, owner.getId(), fan.getId(), "FOLLOW", null, null, at);
        assertThatThrownBy(() -> jdbcTemplate.update(insert, owner.getId(), fan.getId(), "FOLLOW", null, null, at))
                .isInstanceOf(DataIntegrityViolationException.class);
        // 댓글 알림은 같은 사람이 같은 대상에 여러 번 남겨도 각각 저장
        jdbcTemplate.update(insert, owner.getId(), fan.getId(), "POST_COMMENT", review, 1L, at);
        jdbcTemplate.update(insert, owner.getId(), fan.getId(), "POST_COMMENT", review, 2L, at);
        assertThat(notificationCount("type = 'POST_COMMENT'")).isEqualTo(2);
    }

    private long countQueries(Runnable action) {
        statistics.clear();
        action.run();
        return statistics.getPrepareStatementCount();
    }

    private int notificationCount() {
        return notificationCount("1 = 1");
    }

    private int notificationCount(String condition) {
        Integer count = jdbcTemplate.queryForObject("select count(*) from notifications where " + condition,
                Integer.class);
        return count == null ? 0 : count;
    }

    private long createReview(User user, long trackId) throws Exception {
        return idOf(authorized(post("/api/reviews"), user, """
                {"itunesTrackId":%d,"rating":4,"comment":"감상"}
                """.formatted(trackId)).andExpect(status().isCreated()));
    }

    // API 없이 리뷰 행만 필요한 서비스 단위 검증용
    private long createReviewDirectly(User user) {
        try {
            return createReview(user, SEQUENCE.incrementAndGet());
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private long createPost(User user, String title) throws Exception {
        return idOf(authorized(post("/api/board"), user, """
                {"title":"%s","content":"내용"}
                """.formatted(title)).andExpect(status().isCreated()));
    }

    private long createList(User user, String title) throws Exception {
        return idOf(authorized(post("/api/lists"), user, "{\"title\":\"%s\"}".formatted(title))
                .andExpect(status().isCreated()));
    }

    private void addItem(User user, long listId, long trackId) throws Exception {
        authorized(post("/api/lists/" + listId + "/items"), user,
                "{\"type\":\"SONG\",\"itunesId\":%d}".formatted(trackId)).andExpect(status().isCreated());
    }

    private long createComment(String path, User user, String text) throws Exception {
        return idOf(authorized(post(path), user, "{\"comment\":\"%s\"}".formatted(text))
                .andExpect(status().isCreated()));
    }

    private long idOf(ResultActions result) throws Exception {
        return readJson(result).get("id").asLong();
    }

    private JsonNode readJson(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private User newUser(String prefix) {
        return userRepository.save(new User(prefix + "-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private ResultActions authorized(MockHttpServletRequestBuilder request, User user, String body) throws Exception {
        return authorizedAs(request, jwtUtil.createJwtToken(user.getId()), body);
    }

    private ResultActions authorizedAs(MockHttpServletRequestBuilder request, String token, String body)
            throws Exception {
        request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }

    private void clearData() {
        jdbcTemplate.update("delete from notifications");
        jdbcTemplate.update("delete from list_comments");
        jdbcTemplate.update("delete from list_likes");
        jdbcTemplate.update("delete from list_items");
        jdbcTemplate.update("delete from activities where list_id is not null");
        jdbcTemplate.update("delete from lists");
    }
}
