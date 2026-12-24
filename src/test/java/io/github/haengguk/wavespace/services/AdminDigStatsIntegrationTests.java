package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto.SeedGroup;
import io.github.haengguk.wavespace.dto.AdminStatsDigResponseDto.SourceShare;
import io.github.haengguk.wavespace.dto.AdminStatsShareDto;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Point;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.SongVersionFixture;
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

import java.sql.Date;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZonedDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 고정 시계용 설정을 따로 들여와 자기 컨텍스트(와 빈 PostgreSQL)에서 실행. 다른 테스트의 묶음·판단이 집계에 섞이지 않음
@PostgreSqlIntegrationTest
@Import(AdminDigStatsIntegrationTests.FixedClockConfiguration.class)
class AdminDigStatsIntegrationTests {

    // 2026-12-16(수) 14:20 KST. 이번 주 월요일은 12-14, 7일 기간은 12-10~12-16이 걸친 주는 12-07·12-14
    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 16, 14, 20);
    private static final LocalDate THIS_WEEK = LocalDate.of(2026, 12, 14);
    private static final LocalDate LAST_WEEK = LocalDate.of(2026, 12, 7);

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
    private AdminDigStatsCalculator calculator;

    private static long admin;

    @BeforeEach
    void setUp() {
        cacheManager.getCache(CacheConfig.ADMIN_STATS).clear();
        if (jdbc.queryForObject("SELECT COUNT(*) FROM users", Long.class) > 0) {
            return;
        }
        long u1 = user("dig-1");
        long u2 = user("dig-2");
        long u3 = user("dig-3");
        long u4 = user("dig-4");
        admin = user("dig-admin");
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin);
        long s1 = song();
        long s2 = song();
        long s3 = song();
        long s4 = song();
        long s5 = song();
        long s6 = song();

        // d1: 열었고 담고 넘기고 리뷰까지. 퍼널 끝 단계
        long d1 = dig(u1, THIS_WEEK, "BATCH", at(14, 6, 0), at(15, 8, 0), s1, s2, s3);
        feedback(u1, s1, "SAVE", "CHART", at(15, 9, 0));
        feedback(u1, s2, "SKIP", "SIMILAR_ARTIST", at(15, 9, 1));
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) VALUES (?, ?, 8, ?, 0)",
                u1, s3, at(15, 9, 2));
        // d2: 홈 준비로 만들어 연 기록은 없지만 판단이 있어 열어 본 것으로 셈
        dig(u2, THIS_WEEK, "HOME", at(14, 10, 0), null, s1, s2);
        feedback(u2, s1, "SKIP", "CHART", at(14, 11, 0));
        // d3: 열었지만 판단 없음. 묶음 전에 남긴 판단은 묶음 곡 판단이 아님
        dig(u3, THIS_WEEK, "OPEN", at(16, 9, 0), at(16, 9, 0), s4, s5);
        feedback(u3, s4, "SAVE", "CHART", at(1, 9, 0));
        // d4: 지난주 받기만 함. d5는 기간이 걸친 주 밖
        dig(u1, LAST_WEEK, "BATCH", at(7, 6, 0), null, s5, s6);
        dig(u2, LocalDate.of(2026, 11, 30), "BATCH", at(1, 6, 0), null, s5, s6);
        // 묶음 밖 판단. 기간 안 평가 하나, 비교 기간 안 출처 없는 담음 하나
        feedback(u4, s6, "RATE", "FRIEND_RATING", at(12, 20, 0));
        feedback(u4, s5, "SAVE", null, at(5, 20, 0));
        jdbc.update("""
                INSERT INTO taste_neighbors (user_id, neighbor_id, overlap_count, gap_half, match_percent, rank_score,
                                             calculated_at)
                VALUES (?, ?, 6, 1.0, 80, 40.0, ?), (?, ?, 6, 1.0, 80, 40.0, ?)
                """, u1, u2, at(16, 3, 55), u2, u1, at(16, 3, 55));
        assertThat(d1).isPositive();
    }

    @Test
    void 이번_주_진행과_묶음_퍼널은_사용자_화면의_곡_상태와_같은_기준으로_센다() {
        AdminStatsDigResponseDto dig = calculator.digAt(7, NOW);

        // d1 3곡 모두(리뷰 포함), d2 1곡, d3 0곡
        assertThat(dig.week()).extracting("weekStart", "digs", "items", "judgedItems")
                .containsExactly(THIS_WEEK, 3L, 7L, 4L);
        assertThat(dig.funnel()).extracting("fromWeek", "toWeek", "received", "opened", "judged", "saved", "rated")
                .containsExactly(LAST_WEEK, THIS_WEEK, 4L, 3L, 2L, 1L, 1L);
        assertThat(dig.createdBy()).extracting("batch", "open", "home").containsExactly(2L, 1L, 1L);
        assertThat(dig.neighborPairs()).isEqualTo(1);
    }

    @Test
    void 판단은_마지막_판단_시각으로_기간을_나누고_출처별로_담은_수를_센다() {
        AdminStatsDigResponseDto dig = calculator.digAt(7, NOW);

        assertThat(dig.judgements()).extracting("value", "previous").containsExactly(4L, 1L);
        assertThat(dig.saveShare()).isEqualTo(new AdminStatsShareDto(1, 4, null));
        // 12-10 ~ 12-16
        assertThat(dig.actions().save()).extracting(Point::value).containsExactly(0L, 0L, 0L, 0L, 0L, 1L, 0L);
        assertThat(dig.actions().skip()).extracting(Point::value).containsExactly(0L, 0L, 0L, 0L, 1L, 1L, 0L);
        assertThat(dig.actions().rate()).extracting(Point::value).containsExactly(0L, 0L, 1L, 0L, 0L, 0L, 0L);
        // 종류를 남기기 전 기록(시드 종류 없음)은 구분 없음으로
        assertThat(dig.sources()).containsExactly(new SourceShare("CHART", null, 2, 1, 2),
                new SourceShare("FRIEND_RATING", null, 1, 0, 1),
                new SourceShare("SIMILAR_ARTIST", SeedGroup.ETC, 1, 0, 1));
    }

    @Test
    @Transactional
    void 시드를_알게_된_경로별로_나눠_담은_수와_판단한_사람을_센다() {
        long digger = user("dig-seed-groups");
        long other = user("dig-seed-groups-2");
        // 다른 테스트의 기간과 겹치지 않는 달
        LocalDateTime judgedAt = LocalDateTime.of(2026, 10, 5, 9, 0);
        seeded(digger, "SAVE", "SIMILAR_ARTIST", "DIG_SAVE", judgedAt);
        seeded(digger, "SAVE", "SIMILAR_ARTIST", "DIG_SAVE", judgedAt);
        seeded(digger, "SKIP", "SIMILAR_ARTIST", "DIG_SAVE", judgedAt);
        seeded(digger, "SAVE", "SIMILAR_ARTIST", "RATING", judgedAt);
        seeded(digger, "SKIP", "SIMILAR_ARTIST", "PICK", judgedAt);
        seeded(digger, "SKIP", "SIMILAR_ARTIST", "LISTEN_LATER", judgedAt);
        seeded(other, "RATE", "SIMILAR_ARTIST", "RATING", judgedAt);
        seeded(digger, "SAVE", "SIMILAR_ARTIST", "SEED", judgedAt);
        seeded(digger, "SKIP", "SIMILAR_ARTIST", null, judgedAt);
        // 아는 아티스트와 같은 하위 장르는 종류가 있어도 한 줄
        seeded(digger, "SAVE", "KNOWN_ARTIST", "DIG_SAVE", judgedAt);
        seeded(digger, "SKIP", "KNOWN_ARTIST", "RATING", judgedAt);
        seeded(digger, "SKIP", "SUBGENRE_ARTIST", "DIG_SAVE", judgedAt);
        seeded(other, "SAVE", "SUBGENRE_ARTIST", "RATING", judgedAt);
        // 국내 몫은 담기·평가, 아티스트 화면 디깅과 직접 고르기 보충은 구분 없음
        seeded(digger, "SAVE", "LABEL_MATE", "DIG_SAVE", judgedAt);
        seeded(digger, "SKIP", "LABEL_MATE", "SEED", judgedAt);
        seeded(digger, "SAVE", "GENRE_CATALOG", "RATING", judgedAt);
        seeded(digger, "SKIP", "GENRE_CATALOG", null, judgedAt);

        assertThat(calculator.digAt(7, LocalDateTime.of(2026, 10, 6, 12, 0)).sources()).containsExactly(
                new SourceShare("SIMILAR_ARTIST", SeedGroup.RATED, 4, 1, 2),
                new SourceShare("SIMILAR_ARTIST", SeedGroup.SAVED, 3, 2, 1),
                new SourceShare("KNOWN_ARTIST", null, 2, 1, 1),
                new SourceShare("SIMILAR_ARTIST", SeedGroup.ETC, 2, 1, 1),
                new SourceShare("SUBGENRE_ARTIST", null, 2, 1, 2),
                new SourceShare("GENRE_CATALOG", SeedGroup.ETC, 1, 0, 1),
                new SourceShare("GENRE_CATALOG", SeedGroup.RATED, 1, 1, 1),
                new SourceShare("LABEL_MATE", SeedGroup.ETC, 1, 0, 1),
                new SourceShare("LABEL_MATE", SeedGroup.SAVED, 1, 1, 1));
    }

    @Test
    @Transactional
    void 같은_곡의_다른_판에_남긴_평가도_묶음_곡의_평가로_센다() {
        long digger = user("dig-versions");
        // 다른 테스트의 기간과 겹치지 않는 달. 10-05는 월요일
        LocalDateTime openedAt = LocalDateTime.of(2026, 10, 5, 9, 0);
        long inDig = song();
        long otherVersion = song();
        long saved = song();
        long untouched = song();
        SongVersionFixture.group(jdbc, inDig, otherVersion);
        dig(digger, openedAt.toLocalDate(), "BATCH", openedAt, openedAt, inDig, saved, untouched);
        feedback(digger, saved, "SAVE", "CHART", openedAt);
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) VALUES (?, ?, 8, ?, 0)",
                digger, otherVersion, openedAt);

        AdminStatsDigResponseDto dig = calculator.digAt(7, LocalDateTime.of(2026, 10, 6, 12, 0));

        assertThat(dig.week()).extracting("digs", "items", "judgedItems").containsExactly(1L, 3L, 2L);
        assertThat(dig.funnel()).extracting("received", "opened", "judged", "saved", "rated")
                .containsExactly(1L, 1L, 1L, 1L, 1L);
    }

    @Test
    void 관리자만_기간을_골라_볼_수_있다() throws Exception {
        String token = "Bearer " + jwtUtil.createJwtToken(admin);
        mockMvc.perform(get("/api/admin/stats/dig?range=7").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.funnel.received").value(4))
                .andExpect(jsonPath("$.actions.save.length()").value(7));
        mockMvc.perform(get("/api/admin/stats/dig?range=14").header(HttpHeaders.AUTHORIZATION, token))
                .andExpect(status().isBadRequest());
    }

    private long user(String username) {
        jdbc.update("INSERT INTO users (username, password, created_at, signup_method) VALUES (?, 'x', ?, 'PASSWORD')",
                username, at(1, 0, 0));
        return jdbc.queryForObject("SELECT id FROM users WHERE username = ?", Long.class, username);
    }

    private long song() {
        long next = jdbc.queryForObject("SELECT COUNT(*) FROM songs", Long.class) + 1;
        return jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count)
                VALUES (?, ?, '가수', 7700, 2020, 0, 0, 0) RETURNING id
                """, Long.class, 770000 + next, "곡 " + next);
    }

    private long dig(long userId, LocalDate weekStart, String createdBy, LocalDateTime createdAt,
            LocalDateTime openedAt, long... songIds) {
        long digId = jdbc.queryForObject("""
                INSERT INTO weekly_digs (user_id, week_start, created_by, created_at, first_opened_at)
                VALUES (?, ?, ?, ?, ?) RETURNING id
                """, Long.class, userId, Date.valueOf(weekStart), createdBy, createdAt, openedAt);
        for (int i = 0; i < songIds.length; i++) {
            jdbc.update("INSERT INTO weekly_dig_items (weekly_dig_id, position, song_id, source) VALUES (?, ?, ?, 'CHART')",
                    digId, i + 1, songIds[i]);
        }
        return digId;
    }

    private void feedback(long userId, long songId, String action, String source, LocalDateTime at) {
        jdbc.update("""
                INSERT INTO dig_feedback (user_id, song_id, action, source, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """, userId, songId, action, source, at, at);
    }

    private void seeded(long userId, String action, String source, String seedKind, LocalDateTime at) {
        jdbc.update("""
                INSERT INTO dig_feedback (user_id, song_id, action, source, seed_kind, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, userId, song(), action, source, seedKind, at, at);
    }

    private static LocalDateTime at(int dayOfDecember, int hour, int minute) {
        return LocalDateTime.of(2026, 12, dayOfDecember, hour, minute);
    }
}
