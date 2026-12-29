package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.AdminStatsAuditResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsAuditResponseDto.ActionSeries;
import io.github.haengguk.wavespace.dto.AdminStatsCatalogResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsCatalogResponseDto.Concerts;
import io.github.haengguk.wavespace.dto.AdminStatsCatalogResponseDto.Statuses;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto.Hidden;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto.Rating;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto.RatingPoint;
import io.github.haengguk.wavespace.dto.AdminStatsContentResponseDto.ReviewFlow;
import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Count;
import io.github.haengguk.wavespace.dto.AdminStatsShareDto;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Point;
import io.github.haengguk.wavespace.models.AdminAuditAction;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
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
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZonedDateTime;
import java.util.Map;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 고정 시계용 설정을 따로 들여와 자기 컨텍스트(와 빈 PostgreSQL)에서 실행. 다른 테스트의 리뷰·앨범·기록이 집계에 섞이지 않음
@PostgreSqlIntegrationTest
@Import(AdminTabStatsIntegrationTests.FixedClockConfiguration.class)
class AdminTabStatsIntegrationTests {

    // 2026-12-16(수) 14:20 KST. 7일 기간은 12-10~12-16, 비교 기간은 12-03~12-09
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
    private JdbcTemplate jdbc;
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private CacheManager cacheManager;
    @Autowired
    private AdminTabStatsCalculator calculator;

    private static long admin;
    private static long member;

    @BeforeEach
    void setUp() {
        cacheManager.getCache(CacheConfig.ADMIN_STATS).clear();
        if (jdbc.queryForObject("SELECT COUNT(*) FROM users", Long.class) > 0) {
            return;
        }
        long u1 = user("tab-1");
        long u2 = user("tab-2");
        long u3 = user("tab-3");
        admin = user("tab-admin");
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin);
        member = u1;
        long s1 = song(1);
        long s2 = song(2);
        song(3);
        long s4 = song(4);
        long s5 = song(5);
        jdbc.update("UPDATE songs SET catalog_status = 'UNAVAILABLE' WHERE id = ?", s4);
        jdbc.update("UPDATE songs SET catalog_status = 'REMOVED' WHERE id = ?", s5);

        // 리뷰: 기간 안 두 개(하나만 글 있음), 비교 기간 하나, 기간 전 둘은 기간 안에 작성자가 지우거나 신고로 숨김,
        // 기간 안에 쓰고 지운 것 하나
        long r1 = review(u1, s1, 8, "좋아요", at(11, 10), null);
        review(u2, s1, 6, null, at(12, 10), null);
        long r3 = review(u3, s1, 10, null, at(5, 10), null);
        review(u1, s2, 4, null, at(1, 10), at(13, 10));
        long r5 = review(u2, s2, 2, null, at(2, 10), at(14, 9));
        review(u3, s2, 8, "곧 지움", at(12, 11), at(15, 10));
        jdbc.update("""
                INSERT INTO reports (reporter_id, target_type, target_id, reason, status, created_at, action, handled_by,
                                     handled_at)
                VALUES (?, 'REVIEW', ?, 'SPAM', 'RESOLVED', ?, 'HIDE', ?, ?)
                """, u3, r5, at(13, 20), admin, at(14, 9));
        // 좋아요: 기간 하나, 비교 기간 하나, 시각 없는 옛 좋아요 하나
        jdbc.update("INSERT INTO review_likes (user_id, review_id, created_at) VALUES (?, ?, ?)", u2, r1, at(13, 8));
        jdbc.update("INSERT INTO review_likes (user_id, review_id, created_at) VALUES (?, ?, ?)", u1, r3, at(6, 8));
        jdbc.update("INSERT INTO review_likes (user_id, review_id, created_at) VALUES (?, ?, NULL)", u2, r3);
        // 리스트: 공개·비공개 하나씩 남고, 지운 공개 리스트 하나
        list(u1, false, at(11, 9), null);
        list(u2, true, LocalDateTime.of(2026, 11, 1, 9, 0), null);
        list(u3, false, at(12, 9), at(12, 10));

        // 앨범: 기간 안 하나, 비교 기간 하나(제공 중단), 오래된 것 하나(삭제)
        album(1, "ACTIVE", at(11, 4));
        album(2, "UNAVAILABLE", at(5, 4));
        album(3, "REMOVED", LocalDateTime.of(2026, 11, 1, 4, 0));
        jdbc.update("""
                INSERT INTO chart_entries (country, chart_type, rank, title, artist_name, fetched_at)
                VALUES ('KR', 'SONGS', 1, '곡', '가수', ?), ('US', 'SONGS', 1, '곡', '가수', ?)
                """, at(16, 4), at(15, 4));
        long artist = jdbc.queryForObject(
                "INSERT INTO artists (itunes_artist_id, name) VALUES (880001, '공연 가수') RETURNING id", Long.class);
        long c1 = concert("K1", "ACTIVE", true);
        long c2 = concert("K2", "ACTIVE", true);
        concert("K3", "ACTIVE", false);
        concert("K4", "REMOVED", true);
        concertArtist(c1, artist, "CONFIRMED");
        concertArtist(c2, artist, "SUGGESTED");

        audit("USER_SUSPEND", "USER", u2, at(11, 15));
        audit("USER_SESSIONS_REVOKE", "USER", u2, at(12, 15));
        audit("REPORT_HIDE", "REVIEW", r5, at(14, 9));
        audit("REPORT_HIDE", "REVIEW", r1, at(14, 10));
        audit("USER_SUSPEND", "USER", u3, at(4, 15));
    }

    @Test
    void 콘텐츠는_글_비율_평균_별점_좋아요_공개_리스트_숨김_비율과_리뷰_변화를_센다() {
        AdminStatsContentResponseDto content = calculator.contentAt(7, NOW);

        assertThat(content.textReviews()).isEqualTo(new AdminStatsShareDto(1, 2, null));
        // 기간 4.0·3.0, 비교 기간 5.0, 전체는 남은 리뷰 셋(4.0·3.0·5.0)
        assertThat(content.rating()).isEqualTo(new Rating(3.5, 5.0, 2, 4.0));
        assertThat(content.ratingTrend()).hasSize(7);
        assertThat(content.ratingTrend().get(1)).isEqualTo(new RatingPoint(LocalDate.of(2026, 12, 11), 4.0, 1));
        assertThat(content.ratingTrend().get(0)).isEqualTo(new RatingPoint(LocalDate.of(2026, 12, 10), null, 0));
        assertThat(content.reviewLikes()).isEqualTo(new Count(1, 1L));
        assertThat(content.likes().get(3)).isEqualTo(new Point(LocalDate.of(2026, 12, 13), 1L));
        assertThat(content.publicLists()).isEqualTo(new AdminStatsShareDto(1, 2, null));
        // 숨긴 대상 하나, 기간 안에 새로 쓴 것은 지운 것까지 리뷰 셋·리스트 둘
        assertThat(content.hidden()).isEqualTo(new Hidden(1, 5));
        // 기간 초 3 + 새로 3 - 지움 2 - 숨김 1 = 3
        assertThat(content.reviewFlow()).isEqualTo(new ReviewFlow(3, 3, 2, 1, 3));
    }

    // 데이터를 클래스 전체가 함께 쓰므로 여기서 더한 기록은 되돌림
    @Test
    @Transactional
    void 신고_없이_바로_숨긴_것도_숨김으로_세고_신고로도_숨긴_대상은_한_번만_센다() {
        Long removed = jdbc.queryForObject("SELECT id FROM reviews WHERE deleted_at = ?", Long.class, at(13, 10));
        Long reported = jdbc.queryForObject("SELECT target_id FROM reports WHERE action = 'HIDE'", Long.class);
        audit("CONTENT_HIDE", "REVIEW", removed, at(13, 10));
        audit("CONTENT_HIDE", "REVIEW", reported, at(14, 9));

        AdminStatsContentResponseDto content = calculator.contentAt(7, NOW);

        assertThat(content.hidden()).isEqualTo(new Hidden(2, 5));
        // 기간 초 3 + 새로 3 - 지움 1 - 숨김 2 = 3
        assertThat(content.reviewFlow()).isEqualTo(new ReviewFlow(3, 3, 1, 2, 3));
    }

    @Test
    void 카탈로그는_곡_앨범_상태와_앨범_추가_차트_수집_공연_연결을_센다() {
        AdminStatsCatalogResponseDto catalog = calculator.catalogAt(7, NOW);

        assertThat(catalog.songs()).isEqualTo(new Statuses(3, 1, 1));
        assertThat(catalog.albums()).isEqualTo(new Statuses(1, 1, 1));
        assertThat(catalog.albumsAdded()).isEqualTo(new Count(1, 1L));
        assertThat(catalog.albumAdditions().get(1)).isEqualTo(new Point(LocalDate.of(2026, 12, 11), 1L));
        assertThat(catalog.chartFetches()).extracting("country", "fetchedAt")
                .containsExactly(tuple("KR", at(16, 4)),
                        tuple("US", at(15, 4)));
        // 활성 셋 중 상세 받은 둘, 확정 연결 하나, 확신 못 한 후보만 있는 하나
        assertThat(catalog.concerts()).isEqualTo(new Concerts(3, 2, 1, 1));
    }

    @Test
    void 관리_기록은_조치_종류마다_날짜별로_채우고_정지_세션_끊기를_따로_센다() {
        AdminStatsAuditResponseDto audit = calculator.auditAt(7, NOW);

        assertThat(audit.total()).isEqualTo(new Count(4, 1L));
        assertThat(audit.suspensions()).isEqualTo(new Count(1, 1L));
        assertThat(audit.sessionRevokes()).isEqualTo(new Count(1, 0L));
        assertThat(audit.actions()).hasSize(AdminAuditAction.values().length);
        Map<AdminAuditAction, Long> totals = audit.actions().stream().collect(Collectors.toMap(ActionSeries::action,
                series -> series.points().stream().mapToLong(Point::value).sum()));
        assertThat(totals).containsEntry(AdminAuditAction.REPORT_HIDE, 2L)
                .containsEntry(AdminAuditAction.USER_SUSPEND, 1L)
                .containsEntry(AdminAuditAction.JOB_RUN, 0L);
    }

    @Test
    void 관리자만_세_통계를_볼_수_있고_기간은_정해진_값만_받는다() throws Exception {
        String token = "Bearer " + jwtUtil.createJwtToken(admin);
        for (String kind : new String[] {"content", "catalog", "audit"}) {
            mockMvc.perform(get("/api/admin/stats/" + kind + "?range=7").header(HttpHeaders.AUTHORIZATION, token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.range.days").value(7));
            mockMvc.perform(get("/api/admin/stats/" + kind + "?range=14").header(HttpHeaders.AUTHORIZATION, token))
                    .andExpect(status().isBadRequest());
            mockMvc.perform(get("/api/admin/stats/" + kind)
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(member)))
                    .andExpect(status().isForbidden());
        }
    }

    private static LocalDateTime at(int day, int hour) {
        return LocalDateTime.of(2026, 12, day, hour, 0);
    }

    private long user(String username) {
        jdbc.update("INSERT INTO users (username, password, created_at, signup_method) VALUES (?, 'x', ?, 'PASSWORD')",
                username, at(1, 0));
        return jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
    }

    private long song(int n) {
        return jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count)
                VALUES (?, ?, '가수', 8800, 2020, 0, 0, 0) RETURNING id
                """, Long.class, 880000 + n, "곡 " + n);
    }

    private long review(long userId, long songId, int ratingHalf, String comment, LocalDateTime createdAt,
            LocalDateTime deletedAt) {
        return jdbc.queryForObject("""
                INSERT INTO reviews (user_id, song_id, rating_half, comment, created_at, deleted_at, like_count)
                VALUES (?, ?, ?, ?, ?, ?, 0) RETURNING id
                """, Long.class, userId, songId, ratingHalf, comment, createdAt, deletedAt);
    }

    private void list(long userId, boolean isPrivate, LocalDateTime createdAt, LocalDateTime deletedAt) {
        jdbc.update("""
                INSERT INTO lists (user_id, title, is_private, created_at, updated_at, deleted_at)
                VALUES (?, '리스트', ?, ?, ?, ?)
                """, userId, isPrivate, createdAt, createdAt, deletedAt);
    }

    private void album(int n, String status, LocalDateTime createdAt) {
        jdbc.update("INSERT INTO albums (itunes_collection_id, title, catalog_status, created_at) VALUES (?, ?, ?, ?)",
                990000 + n, "앨범 " + n, status, createdAt);
    }

    private long concert(String kopisId, String status, boolean detailed) {
        return jdbc.queryForObject("""
                INSERT INTO concerts (kopis_id, title, genre_name, start_date, end_date, venue_name, catalog_status,
                                      detail_fetched_at, created_at, updated_at)
                VALUES (?, '공연', '대중음악', ?, ?, '공연장', ?, ?, ?, ?) RETURNING id
                """, Long.class, kopisId, LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 21), status,
                detailed ? at(10, 5) : null, at(10, 5), at(10, 5));
    }

    private void concertArtist(long concertId, long artistId, String status) {
        jdbc.update("""
                INSERT INTO concert_artists (concert_id, artist_id, status, match_source, created_at, updated_at)
                VALUES (?, ?, ?, 'CAST', ?, ?)
                """, concertId, artistId, status, at(10, 6), at(10, 6));
    }

    private void audit(String action, String targetType, long targetId, LocalDateTime createdAt) {
        jdbc.update("""
                INSERT INTO admin_audit_logs (admin_id, action, target_type, target_id, created_at)
                VALUES (?, ?, ?, ?, ?)
                """, admin, action, targetType, targetId, createdAt);
    }
}
