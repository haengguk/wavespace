package io.github.haengguk.wavespace.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.AuthTestClient.Session;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.RankingFixture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.net.URI;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

import static io.github.haengguk.wavespace.support.AuthTestClient.ORIGIN;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 검색·조건은 테스트마다 고유한 이름 조각으로 범위를 좁혀 다른 테스트가 남긴 회원과 섞이지 않게 함
@PostgreSqlIntegrationTest
class AdminUserIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private Clock clock;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ArtistRepository artistRepository;

    private final List<Long> createdUsers = new ArrayList<>();
    private RankingFixture fixture;
    private Song song;
    private Song otherSong;
    private LocalDate today;
    private LocalDateTime now;
    private String p;
    private long admin;
    private String adminToken;
    private long exact;
    private long prefix;
    private long target;
    private long reporter1;
    private long reporter2;
    private long liveReview;
    private long deletedReview;
    private long livePost;
    private long hiddenPost;
    private long postComment;

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM admin_audit_logs");
        jdbc.update("DELETE FROM reports");
        fixture = new RankingFixture(userRepository, songRepository, albumRepository, reviewRepository,
                artistRepository);
        song = fixture.song("관리 곡", "관리 가수", 2020, "Pop", CatalogStatus.ACTIVE);
        otherSong = fixture.song("다른 곡", "관리 가수", 2020, "Pop", CatalogStatus.ACTIVE);
        now = LocalDateTime.now(clock).withNano(0);
        today = now.toLocalDate();
        p = "qz" + SEQUENCE.incrementAndGet();

        admin = user("boss" + SEQUENCE.incrementAndGet(), now.minusDays(100));
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin);
        adminToken = jwtUtil.createJwtToken(admin);
        reporter1 = user("rep" + SEQUENCE.incrementAndGet(), now.minusDays(90));
        reporter2 = user("rep" + SEQUENCE.incrementAndGet(), now.minusDays(90));

        exact = user(p, now.minusDays(3));
        prefix = user(p + "b", now.minusDays(2));
        target = user("a" + p, now.minusDays(1));
        jdbc.update("UPDATE users SET email = ?, email_verified_at = ? WHERE id = ?",
                "mail" + p + "@example.com", now.minusDays(1), target);

        // 곡마다 살아 있는 평가는 회원당 하나라 두 곡에 나눔
        liveReview = fixture.rate(otherSong, List.of(entity(target)), 4.0).get(0).getId();
        deletedReview = fixture.rate(song, List.of(entity(target)), 3.0).get(0).getId();
        jdbc.update("UPDATE reviews SET comment = '살아 있는 평가', created_at = ? WHERE id = ?",
                now.minusHours(9), liveReview);
        jdbc.update("UPDATE reviews SET comment = '지운 평가', created_at = ?, deleted_at = ? WHERE id = ?",
                now.minusHours(8), now.minusHours(7), deletedReview);
        livePost = insertPost(target, "살아 있는 글", now.minusHours(6), null);
        hiddenPost = insertPost(target, "숨긴 글", now.minusHours(5), now.minusHours(1));
        jdbc.update("INSERT INTO post_comments (post_id, user_id, comment, created_at, like_count) "
                + "VALUES (?, ?, '글 댓글', ?, 0)", livePost, target, now.minusHours(4));
        postComment = lastId("post_comments", target);

        report(reporter1, "REVIEW", liveReview, now.minusHours(3), "RECEIVED", null);
        report(reporter2, "REVIEW", liveReview, now.minusHours(2), "RECEIVED", null);
        report(reporter1, "POST", hiddenPost, now.minusHours(4), "RESOLVED", "HIDE");
        report(reporter1, "POST_COMMENT", postComment, now.minusHours(1), "DISMISSED", "DISMISS");

        visit(target, today.minusDays(3));
        visit(target, today.minusDays(40));
    }

    // 다른 테스트 클래스가 users를 비울 수 있도록 이 테스트가 만든 참조 행부터 정리
    @AfterEach
    void tearDown() {
        jdbc.update("DELETE FROM admin_audit_logs");
        jdbc.update("DELETE FROM reports");
        String ids = createdUsers.stream().map(String::valueOf).collect(Collectors.joining(","));
        for (String table : List.of("refresh_tokens", "user_daily_visits", "user_identities", "email_tokens",
                "list_comments", "review_comments", "post_comments", "listens", "dig_feedback")) {
            jdbc.update("DELETE FROM " + table + " WHERE user_id IN (" + ids + ")");
        }
        jdbc.update("DELETE FROM lists WHERE user_id IN (" + ids + ")");
        jdbc.update("DELETE FROM posts WHERE user_id IN (" + ids + ")");
        jdbc.update("DELETE FROM follows WHERE follower_id IN (" + ids + ") OR followee_id IN (" + ids + ")");
        fixture.cleanUp();
        jdbc.update("DELETE FROM users WHERE id IN (" + ids + ")");
    }

    @Test
    void 아이디_검색은_정확_앞부분_포함_순이고_행마다_종류별_수가_붙는다() throws Exception {
        jdbc.update("UPDATE users SET avatar_key = ? WHERE id = ?", "avatars/" + p + ".jpg", target);

        // 대문자 검색어도 소문자로 맞춰 찾음
        adminGet("/api/admin/users?q=" + p.toUpperCase())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.items[0].id").value(exact))
                .andExpect(jsonPath("$.items[1].id").value(prefix))
                .andExpect(jsonPath("$.items[2].id").value(target))
                .andExpect(jsonPath("$.items[2].username").value("a" + p))
                .andExpect(jsonPath("$.items[2].avatarPath").value("avatars/" + p + ".jpg"))
                .andExpect(jsonPath("$.items[0].avatarPath").value(nullValue()))
                .andExpect(jsonPath("$.items[2].status").value("ACTIVE"))
                .andExpect(jsonPath("$.items[2].role").value("USER"))
                .andExpect(jsonPath("$.items[2].signupMethod").value("PASSWORD"))
                // 삭제된 평가·글은 수에서 빠지고, 받은 신고는 삭제된 대상의 것까지 셈
                .andExpect(jsonPath("$.items[2].reviewCount").value(1))
                .andExpect(jsonPath("$.items[2].postCount").value(1))
                .andExpect(jsonPath("$.items[2].reportsReceived").value(4))
                .andExpect(jsonPath("$.items[2].lastVisitDate").value(today.minusDays(3).toString()))
                .andExpect(jsonPath("$.items[2].suspendedUntil").value(nullValue()))
                .andExpect(jsonPath("$.items[0].lastVisitDate").value(nullValue()))
                .andExpect(jsonPath("$.items[0].reportsReceived").value(0))
                // 행마다 최근 30일 방문한 날. 40일 전 방문은 칸 밖
                .andExpect(jsonPath("$.visits.from").value(today.minusDays(29).toString()))
                .andExpect(jsonPath("$.visits.to").value(today.toString()))
                .andExpect(jsonPath("$.visits.since").isNotEmpty())
                .andExpect(jsonPath("$.items[2].recentVisits.length()").value(1))
                .andExpect(jsonPath("$.items[2].recentVisits[0]").value(today.minusDays(3).toString()))
                .andExpect(jsonPath("$.items[0].recentVisits.length()").value(0));

        // %·_는 글자 그대로
        adminGet("/api/admin/users?q=" + p.substring(0, 2) + "%25")
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void 로그인_아이디는_정확히_같을_때만_찾고_상세에_보인다() throws Exception {
        String loginId = "login" + p;
        jdbc.update("UPDATE users SET login_id = ? WHERE id = ?", loginId, target);

        adminGet("/api/admin/users?q=" + loginId.toUpperCase())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(target));
        adminGet("/api/admin/users?q=" + loginId.substring(0, loginId.length() - 1))
                .andExpect(jsonPath("$.totalElements").value(0));
        // 사용자 이름 검색 결과에도 그대로 섞여 정확 일치가 맨 앞
        adminGet("/api/admin/users?q=" + p)
                .andExpect(jsonPath("$.items[0].id").value(exact));

        adminGet("/api/admin/users/" + target)
                .andExpect(jsonPath("$.account.loginId").value(loginId));
        adminGet("/api/admin/users/" + exact)
                .andExpect(jsonPath("$.account.loginId").value(nullValue()));
    }

    @Test
    void 이메일은_정확히_같을_때만_회원_번호는_샵과_숫자로_찾는다() throws Exception {
        adminGet("/api/admin/users?q=MAIL" + p.toUpperCase() + "@EXAMPLE.COM")
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(target));
        adminGet("/api/admin/users?q=mail" + p + "@example")
                .andExpect(jsonPath("$.totalElements").value(0));

        adminGet("/api/admin/users?q=%23" + target)
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(target));
        adminGet("/api/admin/users?q=" + target)
                .andExpect(jsonPath("$.items[0].id").value(target));
        adminGet("/api/admin/users?q=%2399999999999999999999")
                .andExpect(jsonPath("$.totalElements").value(0));

        // 탈퇴 회원은 deleted-{id} 아이디로도 찾힘
        long withdrawn = user("gone" + SEQUENCE.incrementAndGet(), now.minusDays(5));
        jdbc.update("UPDATE users SET deleted_at = ?, username = 'deleted-' || id WHERE id = ?", now, withdrawn);
        adminGet("/api/admin/users?q=deleted-" + withdrawn)
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].status").value("WITHDRAWN"));
    }

    @Test
    void 상태_조건은_탈퇴_정지_관리자를_가르고_지난_정지는_활동으로_본다() throws Exception {
        long withdrawn = user(p + "w", now.minusDays(4));
        jdbc.update("UPDATE users SET deleted_at = ?, avatar_key = ? WHERE id = ?", now, "avatars/" + p + "w.jpg",
                withdrawn);
        long otherAdmin = user(p + "adm", now.minusDays(4));
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", otherAdmin);
        LocalDateTime until = now.plusDays(7);
        jdbc.update("UPDATE users SET suspended_until = ?, suspension_reason = '욕설' WHERE id = ?", until, prefix);
        jdbc.update("UPDATE users SET suspended_until = ?, suspension_reason = '지난 정지' WHERE id = ?",
                now.minusDays(1), target);

        assertThat(ids("q=" + p)).containsExactlyInAnyOrder(exact, prefix, target, withdrawn, otherAdmin);
        assertThat(ids("q=" + p + "&status=ACTIVE")).containsExactlyInAnyOrder(exact, target, otherAdmin);
        assertThat(ids("q=" + p + "&status=SUSPENDED")).containsExactly(prefix);
        assertThat(ids("q=" + p + "&status=WITHDRAWN")).containsExactly(withdrawn);
        assertThat(ids("q=" + p + "&status=ADMIN")).containsExactly(otherAdmin);

        // 사진 파일을 지우기 전에 탈퇴했더라도 보이지 않음
        adminGet("/api/admin/users?q=" + p + "&status=WITHDRAWN")
                .andExpect(jsonPath("$.items[0].avatarPath").value(nullValue()));
        adminGet("/api/admin/users?q=" + p + "b&status=SUSPENDED")
                .andExpect(jsonPath("$.items[0].status").value("SUSPENDED"))
                .andExpect(jsonPath("$.items[0].suspendedUntil").value(json(until)));
    }

    @Test
    void 정렬은_가입_방문_평가_신고_순이고_없는_값은_뒤로_간다() throws Exception {
        String s = "sv" + SEQUENCE.incrementAndGet();
        long first = user("x1" + s, now.minusDays(30));
        long second = user("x2" + s, now.minusDays(20));
        long third = user("x3" + s, now.minusDays(10));
        visit(first, today.minusDays(1));
        visit(third, today.minusDays(5));
        fixture.rate(song, List.of(entity(second), entity(third)), 3.0, 5.0);
        fixture.rate(otherSong, List.of(entity(second)), 4.0);
        long firstPost = insertPost(first, "글", now.minusDays(1), null);
        long thirdPost = insertPost(third, "글", now.minusDays(1), null);
        report(reporter1, "POST", firstPost, now, "RECEIVED", null);
        report(reporter2, "POST", firstPost, now, "RECEIVED", null);
        report(reporter1, "POST", thirdPost, now, "RECEIVED", null);

        assertThat(ids("q=" + s)).containsExactly(third, second, first);
        assertThat(ids("q=" + s + "&sort=LAST_VISIT")).containsExactly(first, third, second);
        assertThat(ids("q=" + s + "&sort=REVIEWS")).containsExactly(second, third, first);
        assertThat(ids("q=" + s + "&sort=REPORTS")).containsExactly(first, third, second);
        // 쪽 나눔
        adminGet("/api/admin/users?q=" + s + "&size=2&page=1")
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(first));
    }

    @Test
    void 상세는_가린_이메일과_기기_방문_활동_작성_신고를_보여준다() throws Exception {
        jdbc.update("INSERT INTO user_identities (user_id, provider, provider_user_id, created_at, last_login_at) "
                + "VALUES (?, 'GOOGLE', ?, ?, ?)", target, "g-" + p, now.minusDays(1), now.minusHours(1));
        // 살아 있는 기기 2대: 그대로인 것, 한 번 회전해 새 토큰이 있는 것. 폐기·만료된 묶음은 빠짐
        UUID rotatedFamily = UUID.randomUUID();
        token(target, UUID.randomUUID(), null, null, now.plusDays(10));
        token(target, rotatedFamily, now.minusHours(2), null, now.plusDays(10));
        token(target, rotatedFamily, null, null, now.plusDays(10));
        token(target, UUID.randomUUID(), null, now.minusHours(1), now.plusDays(10));
        token(target, UUID.randomUUID(), null, null, now.minusMinutes(1));

        jdbc.update("INSERT INTO review_comments (review_id, user_id, comment, created_at) VALUES (?, ?, ?, ?)",
                liveReview, target, "리뷰 댓글", now.minusMinutes(30));
        jdbc.update("INSERT INTO lists (user_id, title, created_at, updated_at) VALUES (?, '내 리스트', ?, ?)",
                target, now.minusMinutes(20), now.minusMinutes(20));
        long list = lastId("lists", target);
        jdbc.update("INSERT INTO list_comments (list_id, user_id, comment, created_at, deleted_at) "
                + "VALUES (?, ?, '지운 댓글', ?, ?)", list, target, now.minusMinutes(10), now.minusMinutes(5));
        jdbc.update("INSERT INTO listens (user_id, song_id, listened_on, created_at) VALUES (?, ?, ?, ?)",
                target, song.getId(), today, now);
        long gone = user("gone" + SEQUENCE.incrementAndGet(), now.minusDays(5));
        jdbc.update("UPDATE users SET deleted_at = ? WHERE id = ?", now, gone);
        follow(reporter1, target);
        follow(gone, target);
        follow(target, reporter2);
        // 곡마다 마지막 판단만 남음
        long thirdSong = fixture.song("디깅 곡", "관리 가수", 2020, "Pop", CatalogStatus.ACTIVE).getId();
        digFeedback(target, song.getId(), "SAVE");
        digFeedback(target, otherSong.getId(), "SAVE");
        digFeedback(target, thirdSong, "SKIP");
        LocalDate thisWeek = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));

        ResultActions detail = adminGet("/api/admin/users/" + target);
        detail
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("a" + p))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.withdrawnAt").value(nullValue()))
                .andExpect(jsonPath("$.account.emailMasked").value("ma***@example.com"))
                .andExpect(jsonPath("$.account.emailVerified").value(true))
                .andExpect(jsonPath("$.account.hasPassword").value(true))
                .andExpect(jsonPath("$.account.identities[0].provider").value("GOOGLE"))
                .andExpect(jsonPath("$.account.identities[0].lastLoginAt").value(json(now.minusHours(1))))
                .andExpect(jsonPath("$.account.activeSessions").value(2))
                .andExpect(jsonPath("$.visits.lastVisitDate").value(today.minusDays(3).toString()))
                // 이번 주를 포함한 26주
                .andExpect(jsonPath("$.visits.from").value(thisWeek.minusWeeks(25).toString()))
                .andExpect(jsonPath("$.visits.to").value(today.toString()))
                .andExpect(jsonPath("$.visits.dates.length()").value(2))
                .andExpect(jsonPath("$.visits.dates[0]").value(today.minusDays(40).toString()))
                .andExpect(jsonPath("$.visits.dates[1]").value(today.minusDays(3).toString()))
                // 12주, 오래된 주부터. 주별 합은 활동 합계와 같은 기준
                .andExpect(jsonPath("$.weeklyActivity.length()").value(12))
                .andExpect(jsonPath("$.weeklyActivity[0].weekStart").value(thisWeek.minusWeeks(11).toString()))
                .andExpect(jsonPath("$.weeklyActivity[11].weekStart").value(thisWeek.toString()))
                .andExpect(jsonPath("$.digActions.save").value(2))
                .andExpect(jsonPath("$.digActions.skip").value(1))
                .andExpect(jsonPath("$.digActions.rate").value(0))
                .andExpect(jsonPath("$.activity.reviews").value(1))
                .andExpect(jsonPath("$.activity.posts").value(1))
                .andExpect(jsonPath("$.activity.comments").value(2))
                .andExpect(jsonPath("$.activity.lists").value(1))
                .andExpect(jsonPath("$.activity.listens").value(1))
                .andExpect(jsonPath("$.activity.followers").value(1))
                .andExpect(jsonPath("$.activity.following").value(1))
                // 6종을 합친 시간 역순, 삭제된 것 포함
                .andExpect(jsonPath("$.recentWritings.length()").value(8))
                .andExpect(jsonPath("$.recentWritings[0].type").value("LIST_COMMENT"))
                .andExpect(jsonPath("$.recentWritings[0].deleted").value(true))
                .andExpect(jsonPath("$.recentWritings[0].path").value("/lists/" + list))
                .andExpect(jsonPath("$.recentWritings[1].type").value("LIST"))
                .andExpect(jsonPath("$.recentWritings[2].type").value("REVIEW_COMMENT"))
                .andExpect(jsonPath("$.recentWritings[2].path").value("/reviews/" + liveReview))
                .andExpect(jsonPath("$.recentWritings[3].type").value("POST_COMMENT"))
                .andExpect(jsonPath("$.recentWritings[3].path").value("/board/" + livePost))
                .andExpect(jsonPath("$.recentWritings[4].id").value(hiddenPost))
                .andExpect(jsonPath("$.recentWritings[4].deleted").value(true))
                .andExpect(jsonPath("$.recentWritings[4].hiddenByAdmin").value(true))
                .andExpect(jsonPath("$.recentWritings[5].id").value(livePost))
                .andExpect(jsonPath("$.recentWritings[5].hiddenByAdmin").value(false))
                .andExpect(jsonPath("$.recentWritings[6].id").value(deletedReview))
                .andExpect(jsonPath("$.recentWritings[6].title").value("관리 곡"))
                .andExpect(jsonPath("$.recentWritings[6].deleted").value(true))
                .andExpect(jsonPath("$.recentWritings[6].hiddenByAdmin").value(false))
                // 신고 수는 건 기준, 최근 대상은 대상별 묶음
                .andExpect(jsonPath("$.reports.received").value(2))
                .andExpect(jsonPath("$.reports.hidden").value(1))
                .andExpect(jsonPath("$.reports.dismissed").value(1))
                .andExpect(jsonPath("$.reports.recent.length()").value(3))
                .andExpect(jsonPath("$.reports.recent[0].type").value("POST_COMMENT"))
                .andExpect(jsonPath("$.reports.recent[0].status").value("DISMISSED"))
                .andExpect(jsonPath("$.reports.recent[1].id").value(liveReview))
                .andExpect(jsonPath("$.reports.recent[1].status").value("RECEIVED"))
                .andExpect(jsonPath("$.reports.recent[1].reportCount").value(2))
                .andExpect(jsonPath("$.reports.recent[1].preview").value("살아 있는 평가"))
                .andExpect(jsonPath("$.reports.recent[2].id").value(hiddenPost))
                .andExpect(jsonPath("$.reports.recent[2].status").value("HIDDEN"))
                .andExpect(jsonPath("$.reports.recent[2].deleted").value(true))
                .andExpect(jsonPath("$.auditLogs.length()").value(0));
        // 주별로 나눠도 합은 활동 합계와 같음(지운 평가·글·댓글, 탈퇴한 팔로워 빠짐)
        JsonNode weeks = objectMapper.readTree(detail.andReturn().getResponse().getContentAsString())
                .get("weeklyActivity");
        Map<String, Integer> sums = new HashMap<>();
        weeks.forEach(week -> List.of("reviews", "posts", "comments", "lists", "listens", "followers")
                .forEach(key -> sums.merge(key, week.get(key).asInt(), Integer::sum)));
        assertThat(sums).containsExactlyInAnyOrderEntriesOf(
                Map.of("reviews", 1, "posts", 1, "comments", 2, "lists", 1, "listens", 1, "followers", 1));

        adminGet("/api/admin/users/" + Long.MAX_VALUE).andExpect(status().isNotFound());
    }

    @Test
    void 신고_없이_바로_숨긴_글도_회원_상세에_관리자가_숨김으로_보이고_신고_수에는_들지_않는다() throws Exception {
        audit(admin, "CONTENT_HIDE", "REVIEW", deletedReview, target, null, "{\"preview\":\"지운 평가\"}");

        adminGet("/api/admin/users/" + target)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.recentWritings[?(@.type == 'REVIEW' && @.id == " + deletedReview
                        + ")].hiddenByAdmin").value(true))
                .andExpect(jsonPath("$.recentWritings[?(@.type == 'REVIEW' && @.id == " + liveReview
                        + ")].hiddenByAdmin").value(false))
                .andExpect(jsonPath("$.reports.hidden").value(1))
                .andExpect(jsonPath("$.auditLogs[0].action").value("CONTENT_HIDE"));
    }

    @Test
    void 정지와_해제는_상세의_상태와_관리_기록에_바로_보인다() throws Exception {
        mockMvc.perform(post("/api/admin/users/" + target + "/suspension")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"days\":7,\"reason\":\"욕설 반복\"}"))
                .andExpect(status().isOk());
        adminGet("/api/admin/users/" + target)
                .andExpect(jsonPath("$.status").value("SUSPENDED"))
                .andExpect(jsonPath("$.suspensionReason").value("욕설 반복"))
                .andExpect(jsonPath("$.auditLogs[0].action").value("USER_SUSPEND"))
                .andExpect(jsonPath("$.auditLogs[0].admin.id").value(admin))
                .andExpect(jsonPath("$.auditLogs[0].target.path").value("/admin/users/" + target))
                .andExpect(jsonPath("$.auditLogs[0].note").value("욕설 반복"))
                .andExpect(jsonPath("$.auditLogs[0].details.days").value(7));

        mockMvc.perform(delete("/api/admin/users/" + target + "/suspension")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isNoContent());
        adminGet("/api/admin/users/" + target)
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.suspendedUntil").value(nullValue()))
                .andExpect(jsonPath("$.suspensionReason").value(nullValue()))
                .andExpect(jsonPath("$.auditLogs.length()").value(2))
                .andExpect(jsonPath("$.auditLogs[0].action").value("USER_SUSPENSION_LIFT"))
                .andExpect(jsonPath("$.auditLogs[0].details.previousReason").value("욕설 반복"));
    }

    @Test
    void 모든_기기_로그아웃은_리프레시_토큰을_폐기하고_폐기한_기기_수를_기록한다() throws Exception {
        AuthTestClient client = new AuthTestClient(mockMvc, objectMapper);
        Session phone = client.signUpAndLogin("rv");
        Session laptop = client.login(phone.username());
        long member = jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, phone.username());
        createdUsers.add(member);

        revoke(member, "{\"note\":\"  계정 문의 대응  \"}").andExpect(status().isNoContent());

        client.refresh(phone.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        client.refresh(laptop.refreshToken(), ORIGIN, uniqueIp()).andExpect(status().isUnauthorized());
        Map<String, Object> log = jdbc.queryForMap("SELECT admin_id, action, target_type, target_id, "
                + "subject_user_id, note, details::text AS details FROM admin_audit_logs");
        assertThat(log.get("admin_id")).isEqualTo(admin);
        assertThat(log.get("action")).isEqualTo("USER_SESSIONS_REVOKE");
        assertThat(log.get("target_type")).isEqualTo("USER");
        assertThat(log.get("target_id")).isEqualTo(member);
        assertThat(log.get("subject_user_id")).isEqualTo(member);
        assertThat(log.get("note")).isEqualTo("계정 문의 대응");
        assertThat(objectMapper.readTree((String) log.get("details")).get("revokedFamilies").asInt()).isEqualTo(2);
        adminGet("/api/admin/users/" + member).andExpect(jsonPath("$.account.activeSessions").value(0));

        // 본문 없이도 가능, 메모는 비움
        revoke(member, null).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs WHERE note IS NULL", Long.class))
                .isEqualTo(1);
    }

    @Test
    void 자기_자신과_관리자와_탈퇴_회원은_로그아웃_대상이_아니다() throws Exception {
        long otherAdmin = user("boss" + SEQUENCE.incrementAndGet(), now);
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", otherAdmin);
        long withdrawn = user("gone" + SEQUENCE.incrementAndGet(), now);
        jdbc.update("UPDATE users SET deleted_at = ? WHERE id = ?", now, withdrawn);

        revoke(admin, null).andExpect(status().isBadRequest());
        revoke(otherAdmin, null).andExpect(status().isForbidden());
        revoke(withdrawn, null).andExpect(status().isNotFound());
        revoke(Long.MAX_VALUE, null).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs", Long.class)).isZero();
        // 일반 회원은 403
        mockMvc.perform(post("/api/admin/users/" + exact + "/sessions/revoke")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(target)))
                .andExpect(status().isForbidden());
    }

    @Test
    void 관리_기록은_최신순_커서로_넘기고_대상_경로를_서버가_만든다() throws Exception {
        long secondAdmin = user("boss" + SEQUENCE.incrementAndGet(), now);
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", secondAdmin);
        long hideComment = audit(admin, "REPORT_HIDE", "POST_COMMENT", postComment, target, null,
                "{\"reportCount\":1}");
        long suspend = audit(admin, "USER_SUSPEND", "USER", target, target, "욕설", "{\"days\":7}");
        long job = audit(secondAdmin, "JOB_RUN", "JOB_RUN", 77, null, null, "{\"job\":\"CONCERT_SYNC\"}");
        long revoke = audit(secondAdmin, "USER_SESSIONS_REVOKE", "USER", target, target, null,
                "{\"revokedFamilies\":1}");
        long dismiss = audit(admin, "REPORT_DISMISS", "REVIEW", deletedReview, target, null, null);

        adminGet("/api/admin/audit-logs?size=2")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].id").value(dismiss))
                .andExpect(jsonPath("$.items[0].target.path").value("/reviews/" + deletedReview))
                .andExpect(jsonPath("$.items[0].target.label").value("관리 곡"))
                .andExpect(jsonPath("$.items[0].target.deleted").value(true))
                .andExpect(jsonPath("$.items[0].admin.username").value(username(admin)))
                .andExpect(jsonPath("$.items[0].subjectUser.id").value(target))
                .andExpect(jsonPath("$.items[1].id").value(revoke))
                .andExpect(jsonPath("$.nextCursor").value(revoke))
                .andExpect(jsonPath("$.admins.length()").value(2))
                .andExpect(jsonPath("$.admins[0].id").value(Math.min(admin, secondAdmin)))
                .andExpect(jsonPath("$.admins[1].id").value(Math.max(admin, secondAdmin)));

        adminGet("/api/admin/audit-logs?size=2&before=" + revoke)
                .andExpect(jsonPath("$.items[0].id").value(job))
                .andExpect(jsonPath("$.items[0].target.path").value("/admin/jobs#CONCERT_SYNC"))
                .andExpect(jsonPath("$.items[0].target.label").value("CONCERT_SYNC"))
                .andExpect(jsonPath("$.items[0].subjectUser").value(nullValue()))
                .andExpect(jsonPath("$.items[0].details.job").value("CONCERT_SYNC"))
                .andExpect(jsonPath("$.items[1].id").value(suspend))
                .andExpect(jsonPath("$.items[1].target.path").value("/admin/users/" + target))
                .andExpect(jsonPath("$.items[1].target.label").value("a" + p))
                .andExpect(jsonPath("$.items[1].note").value("욕설"))
                .andExpect(jsonPath("$.nextCursor").value(suspend))
                .andExpect(jsonPath("$.admins").value(nullValue()));

        adminGet("/api/admin/audit-logs?size=2&before=" + suspend)
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(hideComment))
                .andExpect(jsonPath("$.items[0].target.path").value("/board/" + livePost))
                .andExpect(jsonPath("$.items[0].target.label").value("살아 있는 글"))
                .andExpect(jsonPath("$.items[0].target.deleted").value(false))
                .andExpect(jsonPath("$.nextCursor").value(nullValue()));

        assertThat(auditIds("action=USER_SUSPEND")).containsExactly(suspend);
        assertThat(auditIds("adminId=" + secondAdmin)).containsExactly(revoke, job);
        assertThat(auditIds("subject=" + target)).containsExactly(dismiss, revoke, suspend, hideComment);
        assertThat(auditIds("subject=" + target + "&action=REPORT_HIDE")).containsExactly(hideComment);
    }

    // 주소의 %23·%25를 다시 인코딩하지 않도록 URI로 전달
    private ResultActions adminGet(String path) throws Exception {
        return mockMvc.perform(get(URI.create(path)).header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken));
    }

    private ResultActions revoke(long userId, String body) throws Exception {
        var request = post("/api/admin/users/" + userId + "/sessions/revoke")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request);
    }

    private List<Long> ids(String query) throws Exception {
        return itemIds(adminGet("/api/admin/users?" + query).andExpect(status().isOk()));
    }

    private List<Long> auditIds(String query) throws Exception {
        return itemIds(adminGet("/api/admin/audit-logs?" + query).andExpect(status().isOk()));
    }

    private List<Long> itemIds(ResultActions result) throws Exception {
        JsonNode body = objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
        List<Long> ids = new ArrayList<>();
        body.get("items").forEach(item -> ids.add(item.get("id").asLong()));
        return ids;
    }

    // 초가 0이면 toString()은 초를 빼지만 응답에는 항상 초가 있음
    private String json(LocalDateTime time) {
        return DateTimeFormatter.ISO_LOCAL_DATE_TIME.format(time);
    }

    private long user(String username, LocalDateTime createdAt) {
        jdbc.update("INSERT INTO users (username, password, created_at, signup_method) VALUES (?, 'x', ?, 'PASSWORD')",
                username, createdAt);
        long id = jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
        createdUsers.add(id);
        return id;
    }

    private String username(long id) {
        return jdbc.queryForObject("SELECT username FROM users WHERE id = ?", String.class, id);
    }

    private User entity(long id) {
        return userRepository.findById(id).orElseThrow();
    }

    private long insertPost(long userId, String title, LocalDateTime createdAt, LocalDateTime deletedAt) {
        jdbc.update("INSERT INTO posts (user_id, title, content, created_at, deleted_at, like_count, comment_count) "
                + "VALUES (?, ?, '본문', ?, ?, 0, 0)", userId, title, createdAt, deletedAt);
        return lastId("posts", userId);
    }

    private long lastId(String table, long userId) {
        return Objects.requireNonNull(jdbc.queryForObject(
                "SELECT MAX(id) FROM " + table + " WHERE user_id = ?", Long.class, userId));
    }

    private void report(long reporterId, String type, long targetId, LocalDateTime at, String status,
            String action) {
        jdbc.update("INSERT INTO reports (reporter_id, target_type, target_id, reason, created_at, status, action, "
                        + "handled_by, handled_at) VALUES (?, ?, ?, 'ABUSE', ?, ?, ?, ?, ?)",
                reporterId, type, targetId, at, status, action, action == null ? null : admin,
                action == null ? null : at.plusMinutes(1));
    }

    private void visit(long userId, LocalDate date) {
        jdbc.update("INSERT INTO user_daily_visits (visit_date, user_id) VALUES (?, ?)", date, userId);
    }

    private void digFeedback(long userId, long songId, String action) {
        jdbc.update("INSERT INTO dig_feedback (user_id, song_id, action, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                userId, songId, action, now, now);
    }

    private void follow(long follower, long followee) {
        jdbc.update("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)",
                follower, followee, now);
    }

    private void token(long userId, UUID family, LocalDateTime rotatedAt, LocalDateTime revokedAt,
            LocalDateTime expiresAt) {
        jdbc.update("INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at, created_at, rotated_at, "
                        + "revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                userId, family, UUID.randomUUID().toString().replace("-", "") + "0".repeat(32),
                expiresAt, now.minusDays(1), rotatedAt, revokedAt);
    }

    private long audit(long adminId, String action, String targetType, long targetId, Long subjectUserId,
            String note, String details) {
        jdbc.update("INSERT INTO admin_audit_logs (admin_id, action, target_type, target_id, subject_user_id, note, "
                        + "details, created_at) VALUES (?, ?, ?, ?, ?, ?, CAST(? AS jsonb), ?)",
                adminId, action, targetType, targetId, subjectUserId, note, details, now);
        return jdbc.queryForObject("SELECT MAX(id) FROM admin_audit_logs", Long.class);
    }
}
