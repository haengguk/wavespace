package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.AdminStatsActivityHoursResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsEngagementResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsEngagementResponseDto.KeyCount;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsReportsResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsReportsResponseDto.ReasonSeries;
import io.github.haengguk.wavespace.dto.AdminStatsShareDto;
import io.github.haengguk.wavespace.dto.AdminStatsRetentionResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsRetentionResponseDto.Cell;
import io.github.haengguk.wavespace.dto.AdminStatsRetentionResponseDto.Cohort;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Point;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Unit;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.RankingFixture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Objects;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 고정 시계용 설정을 따로 들여와 자기 컨텍스트(와 빈 PostgreSQL)에서 실행. 다른 테스트의 행이 집계에 섞이지 않음
@PostgreSqlIntegrationTest
@Import(AdminStatsIntegrationTests.FixedClockConfiguration.class)
class AdminStatsIntegrationTests {

    // 2026-12-16(수) 14:20 KST. 이번 주 월요일은 12-14, 7일 기간은 12-10~12-16, 비교 기간은 12-03~12-09
    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 16, 14, 20);

    @TestConfiguration(proxyBeanMethods = false)
    static class FixedClockConfiguration {
        @Bean
        @Primary
        Clock fixedClock() {
            return Clock.fixed(ZonedDateTime.of(NOW, ClockConfig.SERVICE_ZONE).toInstant(), ClockConfig.SERVICE_ZONE);
        }
    }

    @Autowired
    private AdminStatsCalculator calculator;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private CacheManager cacheManager;
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtUtil jwtUtil;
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

    private static long a;
    private static long b;
    private static long c;
    private static long d;
    private static long e;
    private static long admin;
    private static long postId;
    private static long reviewA;

    @BeforeEach
    void setUp() {
        cacheManager.getCache(CacheConfig.ADMIN_STATS).clear();
        if (jdbc.queryForObject("SELECT COUNT(*) FROM users", Long.class) > 0) {
            return;
        }
        a = user("stats-a", at(16, 10, 0), "PASSWORD");
        b = user("stats-b", at(10, 0, 0), "GOOGLE");
        c = user("stats-c", LocalDateTime.of(2026, 12, 9, 23, 59, 59), "PASSWORD");
        d = user("stats-d", at(1, 9, 0), "KAKAO");
        e = user("stats-e", LocalDateTime.of(2026, 11, 1, 9, 0), "PASSWORD");
        admin = user("stats-admin", LocalDateTime.of(2026, 11, 1, 8, 0), "PASSWORD");
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin);
        jdbc.update("UPDATE users SET suspended_until = ? WHERE id = ?", at(20, 0, 0), e);
        jdbc.update("UPDATE users SET onboarded_at = ? WHERE id = ?", at(16, 10, 5), a);
        // 깔때기: a는 비밀번호 가입이라 이메일 인증이 있어야 통과, c는 7일 창이 끝난 뒤 돌아온 끝 단계까지
        jdbc.update("UPDATE users SET email = 'stats-a@example.com', email_verified_at = ? WHERE id = ?",
                at(16, 10, 1), a);
        jdbc.update("UPDATE users SET email = 'stats-c@example.com', email_verified_at = ?, onboarded_at = ? "
                + "WHERE id = ?", at(9, 23, 59), at(9, 23, 59), c);
        // 탈퇴는 기간 안 탈퇴로 세고 구성·선호 장르에서는 빠짐
        jdbc.update("UPDATE users SET deleted_at = ?, username = 'deleted-' || id WHERE id = ?", at(12, 0, 0), d);
        jdbc.update("INSERT INTO user_preferred_genres (user_id, genre) VALUES (?, 'POP'), (?, 'ROCK'), (?, 'POP'), "
                + "(?, 'JAZZ')", a, a, b, d);

        RankingFixture fixture = new RankingFixture(userRepository, songRepository, albumRepository,
                reviewRepository, artistRepository);
        Song song = fixture.song("통계 곡", "통계 가수", 2020, "Pop", CatalogStatus.ACTIVE);
        List<Review> songReviews = fixture.rate(song, List.of(entity(a), entity(b), entity(c), entity(e)),
                4.5, 3.0, 2.0, 5.0);
        reviewA = songReviews.get(0).getId();
        review(reviewA, at(16, 9, 0), "좋아요", null);
        review(songReviews.get(1).getId(), at(10, 0, 0), "   ", null);
        review(songReviews.get(2).getId(), at(11, 0, 0), "지운 리뷰", at(11, 1, 0));
        review(songReviews.get(3).getId(), at(5, 0, 0), "비교 기간", null);
        Artist artist = fixture.artist("통계 아티스트");
        review(fixture.rate(artist, List.of(entity(a)), 5.0).get(0).getId(), at(12, 0, 0), null, null);
        // 7일·비교 기간 밖(12-01)이라 30일 깔때기에만 잡힘
        review(fixture.rate(artist, List.of(entity(c)), 4.0).get(0).getId(), at(1, 9, 0), null, null);

        postId = post(a, at(13, 0, 0), null);
        post(b, at(14, 0, 0), at(14, 1, 0));
        jdbc.update("INSERT INTO post_comments (post_id, user_id, comment, created_at, like_count) "
                + "VALUES (?, ?, '댓글', ?, 0)", postId, b, at(15, 0, 0));
        jdbc.update("INSERT INTO review_comments (review_id, user_id, comment, created_at) VALUES (?, ?, '리뷰 댓글', ?)",
                reviewA, c, at(14, 0, 0));
        jdbc.update("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)", a, b, at(16, 11, 0));
        jdbc.update("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)", c, a, at(9, 12, 0));

        visit(a, 16);
        visit(b, 10);
        visit(b, 11);
        visit(b, 16);
        visit(c, 9);
        visit(c, 14);
        visit(e, 12);

        // 접수 대기 하나, 같은 대상 두 건을 2시간 뒤에 한 번에 처리한 것 하나
        jdbc.update("INSERT INTO reports (reporter_id, target_type, target_id, reason, created_at) "
                + "VALUES (?, 'REVIEW', ?, 'SPAM', ?)", c, reviewA, at(15, 8, 0));
        handledReport(c, at(13, 10, 0));
        handledReport(e, at(13, 11, 0));
    }

    @Test
    void 개요는_기간_경계와_삭제_제외와_비교_기간을_지킨다() {
        AdminStatsOverviewResponseDto overview = calculator.overviewAt(7, NOW);

        assertThat(overview.generatedAt()).isEqualTo(NOW);
        assertThat(overview.range().from()).isEqualTo(LocalDate.of(2026, 12, 10));
        assertThat(overview.range().previousFrom()).isEqualTo(LocalDate.of(2026, 12, 3));
        assertThat(overview.visitsSince()).isEqualTo(LocalDate.of(2026, 12, 9));
        assertThat(overview.members()).extracting("total", "suspended", "withdrawnInRange")
                .containsExactly(5L, 1L, 1L);

        // 첫날 0시 가입(b)은 들어가고, 하루 전 23:59:59 가입(c)은 비교 기간
        assertThat(overview.kpis().signups()).extracting("value", "previous").containsExactly(2L, 1L);
        // 삭제한 리뷰는 빠지고, 공백뿐인 본문은 글 있는 리뷰가 아님
        assertThat(overview.kpis().reviews()).extracting("value", "previous", "withText")
                .containsExactly(3L, 1L, 1L);
        assertThat(overview.kpis().posts()).extracting("value", "previous").containsExactly(1L, 0L);
        assertThat(overview.kpis().comments()).extracting("value", "previous").containsExactly(2L, 0L);

        // 기록이 12-09부터라 12-03부터의 비교 기간을 덮지 못함. 하루 평균은 6줄 ÷ 7일
        assertThat(overview.kpis().visitors()).extracting("value", "previous", "dailyAverage", "stickiness")
                .containsExactly(4L, null, 0.9, null);

        assertThat(overview.reports()).extracting("receivedInRange", "handledTargetsInRange", "medianHandlingMinutes")
                .containsExactly(3L, 1L, 120L);
        assertThat(overview.attention().pendingReportTargets()).isEqualTo(1);
        assertThat(overview.attention().oldestPendingReportAt()).isEqualTo(at(15, 8, 0));
        assertThat(overview.attention().failingJobs()).isEmpty();
    }

    @Test
    void 일별_추이는_빈_날을_0으로_채운다() {
        AdminStatsTrendsResponseDto trends = calculator.trendsAt(7, NOW);

        assertThat(trends.unit()).isEqualTo(Unit.DAY);
        assertThat(trends.series().signups()).extracting(Point::date, Point::value).containsExactly(
                tuple(day(10), 1L), tuple(day(11), 0L), tuple(day(12), 0L), tuple(day(13), 0L),
                tuple(day(14), 0L), tuple(day(15), 0L), tuple(day(16), 1L));
        assertThat(trends.series().visitors()).extracting(Point::value)
                .containsExactly(1L, 1L, 1L, 0L, 1L, 0L, 2L);
        assertThat(trends.series().comments()).extracting(Point::value)
                .containsExactly(0L, 0L, 0L, 0L, 1L, 1L, 0L);
        assertThat(trends.series().follows()).extracting(Point::value)
                .containsExactly(0L, 0L, 0L, 0L, 0L, 0L, 1L);
        assertThat(trends.series().listens()).allSatisfy(point -> assertThat(point.value()).isZero());
    }

    @Test
    void 주_단위_추이는_주의_서로_다른_방문_회원을_세고_기록_전_주는_비운다() {
        AdminStatsTrendsResponseDto trends = calculator.trendsAt(90, NOW);

        assertThat(trends.unit()).isEqualTo(Unit.WEEK);
        List<Point> visitors = trends.series().visitors();
        // 기간 첫날 09-18(금)이 든 주의 월요일부터 이번 주 월요일까지
        assertThat(visitors.get(0).date()).isEqualTo(LocalDate.of(2026, 9, 14));
        assertThat(visitors.get(visitors.size() - 1).date()).isEqualTo(day(14));
        // 12-07 주: b 두 번, c, e → 3명. 12-14 주: a, b, c → 3명. 그 앞 주는 기록 전이라 null
        assertThat(visitors.subList(visitors.size() - 3, visitors.size())).extracting(Point::value)
                .containsExactly(null, 3L, 3L);
        assertThat(trends.series().signups().subList(visitors.size() - 3, visitors.size()))
                .extracting(Point::value).containsExactly(1L, 2L, 1L);
    }

    @Test
    void 구성은_대상_평점_가입_경로_장르_깔때기_사람을_모은다() {
        jdbc.update("UPDATE users SET avatar_key = 'avatars/stats-a.jpg' WHERE id = ?", a);
        AdminStatsEngagementResponseDto weekly = calculator.engagementAt(7, NOW);

        assertThat(weekly.reviewTargets()).extracting(KeyCount::key, KeyCount::count)
                .containsExactly(tuple("SONG", 2L), tuple("ALBUM", 0L), tuple("ARTIST", 1L));
        assertThat(weekly.ratingDistribution()).hasSize(10)
                .filteredOn(rating -> rating.count() > 0)
                .extracting("ratingHalf").containsExactly(6, 9, 10);
        assertThat(weekly.signupMethods()).extracting(KeyCount::key, KeyCount::count).containsExactly(
                tuple("PASSWORD", 4L), tuple("GOOGLE", 1L), tuple("NAVER", 0L), tuple("KAKAO", 0L));
        assertThat(weekly.preferredGenres()).extracting(KeyCount::key, KeyCount::count)
                .containsExactly(tuple("POP", 2L), tuple("ROCK", 1L));

        // b는 소셜 가입이라 인증을 통과하지만 온보딩 전에서 멈춤. a는 팔로우까지 갔지만 가입 뒤 7일 창이 끝나지 않음
        assertThat(weekly.funnel()).extracting("signups", "verified", "onboarded", "rated", "followed",
                "returnEligible", "returned").containsExactly(2L, 2L, 1L, 1L, 1L, 0L, 0L);

        assertThat(weekly.activeMembers()).extracting("id", "avatarPath", "activityCount")
                .containsExactly(tuple(a, "avatars/stats-a.jpg", 3L), tuple(b, null, 2L), tuple(c, null, 1L));
        assertThat(weekly.recentSignups()).extracting("id", "avatarPath")
                .startsWith(tuple(a, "avatars/stats-a.jpg"), tuple(b, null), tuple(c, null));

        // 30일: 탈퇴한 d(카카오)도 가입으로 세고 인증까지 통과. c(12-09 가입)는 창이 끝났고 12-14에 다시 옴
        AdminStatsEngagementResponseDto monthly = calculator.engagementAt(30, NOW);
        assertThat(monthly.funnel()).extracting("signups", "verified", "onboarded", "rated", "followed",
                "returnEligible", "returned").containsExactly(4L, 4L, 2L, 2L, 2L, 1L, 1L);
    }

    @Test
    void 신고_요약은_대기열_변화가_맞아떨어지고_처리_시간은_대상_단위로_센다() throws Exception {
        // 기간 전(12-08)에 들어와 기간 안(12-11)에 기각한 신고. 기간 초 대기에 들고 기각으로 빠짐
        jdbc.update("INSERT INTO reports (reporter_id, target_type, target_id, reason, created_at, status, action, "
                        + "handled_by, handled_at) VALUES (?, 'REVIEW', ?, 'PRIVACY', ?, 'DISMISSED', 'DISMISS', ?, ?)",
                b, reviewA, at(8, 10, 0), admin, at(11, 9, 0));
        try {
            AdminStatsReportsResponseDto reports = calculator.reportsAt(7, NOW);

            assertThat(reports.pendingTargets()).isEqualTo(1);
            assertThat(reports.oldestPendingAt()).isEqualTo(at(15, 8, 0));
            // 12-08 신고는 비교 기간(12-03~12-09) 접수
            assertThat(reports.received()).extracting("value", "previous").containsExactly(3L, 1L);
            // 기간 초 1 + 접수 3 − 숨김 2 − 기각 1 = 지금 1
            assertThat(reports.queue()).extracting("start", "received", "hidden", "dismissed", "end")
                    .containsExactly(1L, 3L, 2L, 1L, 1L);
            // 처리 두 번: 글 두 건을 2시간 만에, 리뷰 한 건을 71시간 만에. 중앙값은 둘의 가운데
            assertThat(reports.handledTargets()).isEqualTo(2);
            assertThat(reports.medianHandlingMinutes()).isEqualTo(2190L);
            assertThat(reports.handledWithinDay()).isEqualTo(new AdminStatsShareDto(1, 2, null));
            assertThat(reports.reasons()).extracting(ReasonSeries::reason)
                    .containsExactly("ABUSE", "SPAM", "COPYRIGHT", "PRIVACY", "OTHER");
            assertThat(reports.reasons().get(0).points()).extracting(Point::value)
                    .containsExactly(0L, 0L, 0L, 2L, 0L, 0L, 0L);
            assertThat(reports.reasons().get(1).points()).extracting(Point::value)
                    .containsExactly(0L, 0L, 0L, 0L, 0L, 1L, 0L);
            assertThat(reports.reasons().get(3).points()).allSatisfy(point -> assertThat(point.value()).isZero());

            // 처리하는 화면이라 캐시하지 않아 새 신고가 바로 보임
            String adminToken = "Bearer " + jwtUtil.createJwtToken(admin);
            mockMvc.perform(get("/api/admin/stats/reports?range=7").header(HttpHeaders.AUTHORIZATION, adminToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.queue.end").value(1));
            jdbc.update("INSERT INTO reports (reporter_id, target_type, target_id, reason, created_at) "
                    + "VALUES (?, 'POST', ?, 'SPAM', ?)", a, postId, at(16, 13, 0));
            mockMvc.perform(get("/api/admin/stats/reports?range=7").header(HttpHeaders.AUTHORIZATION, adminToken))
                    .andExpect(jsonPath("$.queue.end").value(2))
                    .andExpect(jsonPath("$.reasons[1].points[6].value").value(1));
        } finally {
            jdbc.update("DELETE FROM reports WHERE reason = 'PRIVACY' OR (reporter_id = ? AND target_type = 'POST')", a);
        }
    }

    @Test
    void 활동_시간은_삭제를_빼고_서비스_시간대의_요일과_시로_나눈다() {
        AdminStatsActivityHoursResponseDto hours = calculator.activityHoursAt(7, NOW);

        assertThat(hours.range().from()).isEqualTo(day(10));
        assertThat(hours.cells()).hasSize(7).allSatisfy(row -> assertThat(row).hasSize(24));
        // 월 0시 리뷰 댓글(12-14), 화 0시 글 댓글(12-15), 수 9시 리뷰(12-16), 목 0시 리뷰(12-10),
        // 토 0시 아티스트 리뷰(12-12), 일 0시 글(12-13). 지운 리뷰(12-11 금)·지운 글(12-14)은 빠짐
        assertThat(hours.total()).isEqualTo(6);
        assertThat(hours.cells().get(0).get(0)).isEqualTo(1L);
        assertThat(hours.cells().get(1).get(0)).isEqualTo(1L);
        assertThat(hours.cells().get(2).get(9)).isEqualTo(1L);
        assertThat(hours.cells().get(3).get(0)).isEqualTo(1L);
        assertThat(hours.cells().get(4)).allSatisfy(count -> assertThat(count).isZero());
        assertThat(hours.cells().get(5).get(0)).isEqualTo(1L);
        assertThat(hours.cells().get(6).get(0)).isEqualTo(1L);
    }

    @Test
    void 재방문은_가입_주_다음_주부터_세고_오지_않은_주와_기록_전_주를_뺀다() {
        AdminStatsRetentionResponseDto retention = calculator.retentionAt(4, NOW);

        assertThat(retention.cohorts()).extracting(Cohort::week, Cohort::size).containsExactly(
                tuple(LocalDate.of(2026, 11, 23), 0L), tuple(LocalDate.of(2026, 11, 30), 1L),
                tuple(day(7), 2L), tuple(day(14), 1L));
        // 11-23 가입 주의 1주차(11-30 주)는 기록 시작(12-09) 전에 끝나 빠짐
        assertThat(retention.cohorts().get(0).cells()).extracting(Cell::k).containsExactly(2, 3);
        assertThat(retention.cohorts().get(1).cells()).extracting(Cell::k, Cell::returned)
                .containsExactly(tuple(1, 0L), tuple(2, 0L));
        assertThat(retention.cohorts().get(2).cells()).extracting(Cell::k, Cell::returned, Cell::ratio)
                .containsExactly(tuple(1, 2L, null));
        assertThat(retention.cohorts().get(3).cells()).isEmpty();
    }

    @Test
    void API는_관리자만_쓰고_기간을_검증하고_5분_캐시로_같은_값을_준다() throws Exception {
        String adminToken = "Bearer " + jwtUtil.createJwtToken(admin);
        String userToken = "Bearer " + jwtUtil.createJwtToken(a);

        mockMvc.perform(get("/api/admin/stats/overview").header(HttpHeaders.AUTHORIZATION, userToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/stats/overview?range=14").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/admin/stats/retention?weeks=3").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/admin/stats/overview?range=7").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.generatedAt").value("2026-12-16T14:20:00"))
                .andExpect(jsonPath("$.range.from").value("2026-12-10"))
                .andExpect(jsonPath("$.kpis.signups.value").value(2))
                .andExpect(jsonPath("$.kpis.visitors.previous").doesNotExist());

        // 캐시 안에서는 새 가입이 바로 보이지 않음
        long late = user("stats-late", at(16, 13, 0), "PASSWORD");
        mockMvc.perform(get("/api/admin/stats/overview?range=7").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(jsonPath("$.kpis.signups.value").value(2));
        cacheManager.getCache(CacheConfig.ADMIN_STATS).clear();
        mockMvc.perform(get("/api/admin/stats/overview?range=7").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(jsonPath("$.kpis.signups.value").value(3));
        jdbc.update("DELETE FROM users WHERE id = ?", late);

        mockMvc.perform(get("/api/admin/stats/trends?range=90").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unit").value("WEEK"));
        mockMvc.perform(get("/api/admin/stats/engagement").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.range.days").value(30));
        mockMvc.perform(get("/api/admin/stats/activity-hours?range=7").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cells.length()").value(7))
                .andExpect(jsonPath("$.cells[2][9]").value(1))
                .andExpect(jsonPath("$.total").value(6));
        mockMvc.perform(get("/api/admin/stats/activity-hours?range=14").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/admin/stats/retention").header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.weeks").value(8))
                .andExpect(jsonPath("$.cohorts.length()").value(8));
    }

    private long user(String username, LocalDateTime createdAt, String method) {
        jdbc.update("INSERT INTO users (username, password, created_at, signup_method) VALUES (?, 'x', ?, ?)",
                username, createdAt, method);
        return jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
    }

    private User entity(long id) {
        return userRepository.findById(id).orElseThrow();
    }

    private void review(long id, LocalDateTime createdAt, String comment, LocalDateTime deletedAt) {
        jdbc.update("UPDATE reviews SET created_at = ?, comment = ?, deleted_at = ? WHERE id = ?",
                createdAt, comment, deletedAt, id);
    }

    private long post(long userId, LocalDateTime createdAt, LocalDateTime deletedAt) {
        jdbc.update("INSERT INTO posts (user_id, title, content, created_at, deleted_at, like_count, comment_count) "
                + "VALUES (?, '통계 글', '본문', ?, ?, 0, 0)", userId, createdAt, deletedAt);
        return Objects.requireNonNull(jdbc.queryForObject(
                "SELECT MAX(id) FROM posts WHERE user_id = ?", Long.class, userId));
    }

    private void handledReport(long reporterId, LocalDateTime reportedAt) {
        jdbc.update("INSERT INTO reports (reporter_id, target_type, target_id, reason, created_at, status, action, "
                        + "handled_by, handled_at) VALUES (?, 'POST', ?, 'ABUSE', ?, 'RESOLVED', 'HIDE', ?, ?)",
                reporterId, postId, reportedAt, admin, at(13, 12, 0));
    }

    private void visit(long userId, int dayOfDecember) {
        jdbc.update("INSERT INTO user_daily_visits (visit_date, user_id) VALUES (?, ?)", day(dayOfDecember), userId);
    }

    private static LocalDate day(int dayOfDecember) {
        return LocalDate.of(2026, 12, dayOfDecember);
    }

    private static LocalDateTime at(int dayOfDecember, int hour, int minute) {
        return LocalDateTime.of(2026, 12, dayOfDecember, hour, minute);
    }
}
