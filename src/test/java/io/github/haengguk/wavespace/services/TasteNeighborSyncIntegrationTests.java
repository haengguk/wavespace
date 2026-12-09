package io.github.haengguk.wavespace.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.dto.TasteMatchResponseDto;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.TasteMatchRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.TasteNeighborSyncService.SyncResult;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 취향 이웃 전체 계산을 실제 PostgreSQL에서 확인. 계산은 DB 전체 회원을 보므로 이 테스트의 회원 줄만 비교하고,
// 다른 테스트의 회원을 가리키는 줄이 남아 회원 삭제를 막지 않도록 끝날 때 표를 비움
@PostgreSqlIntegrationTest
class TasteNeighborSyncIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 492);
    private static final String RUNS = "/api/admin/jobs/TASTE_NEIGHBOR_SYNC/runs";

    @Autowired
    private TasteNeighborSyncService syncService;
    @Autowired
    private TasteMatchService tasteMatchService;
    @Autowired
    private TasteMatchRepository tasteMatchRepository;
    @Autowired
    private WithdrawalService withdrawalService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;

    private final List<Long> userIds = new ArrayList<>();
    private final List<Long> songIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM job_runs WHERE job = 'TASTE_NEIGHBOR_SYNC'");
    }

    @AfterEach
    void tearDown() {
        jdbc.update("DELETE FROM taste_neighbors");
        jdbc.update("DELETE FROM job_runs WHERE job = 'TASTE_NEIGHBOR_SYNC'");
        for (Long userId : userIds) {
            jdbc.update("DELETE FROM admin_audit_logs WHERE admin_id = ?", userId);
            jdbc.update("DELETE FROM reviews WHERE user_id = ?", userId);
        }
        for (Long songId : songIds) {
            jdbc.update("DELETE FROM songs WHERE id = ?", songId);
        }
        for (Long userId : userIds) {
            jdbc.update("DELETE FROM users WHERE id = ?", userId);
        }
    }

    @Test
    void 프로필의_실시간_값과_같은_결과를_쌍마다_두_줄로_저장하고_겹침이_모자란_쌍은_뺀다() {
        User a = user("neighbor-a");
        User b = user("neighbor-b");
        User c = user("neighbor-c");
        User loner = user("neighbor-loner");
        // 반 단위 차 1·1·1·1·1·2 → 평균 7/6. 퍼센트는 100 - (7/6) × 20 = 76.67 → 77
        for (int gap : new int[] {1, 1, 1, 1, 1, 2}) {
            share(a, 9, b, 9 - gap);
        }
        // 4팀이라 이웃이 아님
        for (int i = 0; i < 4; i++) {
            share(a, 8, c, 8);
        }
        for (int i = 0; i < 5; i++) {
            share(b, 10, c, 10);
        }
        review(loner, song(), 8);

        SyncResult result = syncService.sync();

        assertThat(result.pairs()).isGreaterThanOrEqualTo(2);
        assertThat(result.users()).isGreaterThanOrEqualTo(4);
        Map<String, Map<String, Object>> rows = rowsOf(a, b, c, loner);
        assertThat(rows.keySet()).containsExactlyInAnyOrder(key(a, b), key(b, a), key(b, c), key(c, b));

        TasteMatchResponseDto profile = tasteMatchService.getMatch(a.getId(), b.getId());
        assertThat(profile.matchPercent()).isEqualTo(77);
        for (String pair : List.of(key(a, b), key(b, a))) {
            Map<String, Object> row = rows.get(pair);
            assertThat(row.get("match_percent")).isEqualTo(profile.matchPercent());
            assertThat(row.get("overlap_count")).isEqualTo(profile.overlapCount());
            assertThat((BigDecimal) row.get("gap_half")).isEqualByComparingTo("1.17");
            // 77 × 6 / 11
            assertThat((BigDecimal) row.get("rank_score")).isEqualByComparingTo("42.00");
        }
        TasteMatchResponseDto close = tasteMatchService.getMatch(c.getId(), b.getId());
        assertThat(rows.get(key(c, b)).get("match_percent")).isEqualTo(close.matchPercent()).isEqualTo(100);
        assertThat((BigDecimal) rows.get(key(c, b)).get("rank_score")).isEqualByComparingTo("50.00");
    }

    @Test
    void 다시_돌려도_같은_결과이고_겹침이_줄어든_쌍은_다음_계산에서_빠진다() {
        User a = user("again-a");
        User b = user("again-b");
        User c = user("again-c");
        for (int i = 0; i < 5; i++) {
            share(a, 9, b, 8);
        }
        List<Long> bcSongs = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            bcSongs.add(share(b, 7, c, 9));
        }

        syncService.sync();
        Map<String, Map<String, Object>> first = rowsOf(a, b, c);
        syncService.sync();
        Map<String, Map<String, Object>> second = rowsOf(a, b, c);

        assertThat(second).isEqualTo(first).hasSize(4);

        jdbc.update("UPDATE reviews SET deleted_at = LOCALTIMESTAMP WHERE user_id = ? AND song_id = ?",
                c.getId(), bcSongs.get(0));
        syncService.sync();

        assertThat(rowsOf(a, b, c).keySet()).containsExactlyInAnyOrder(key(a, b), key(b, a));
    }

    @Test
    void 탈퇴하면_그_사람이_낀_줄은_양쪽_모두_지워지고_다시_계산해도_생기지_않는다() {
        User a = user("leave-a");
        User leaver = userRepository.save(new User("leave-b-" + IDS.incrementAndGet(),
                passwordEncoder.encode("password-1")));
        userIds.add(leaver.getId());
        User c = user("leave-c");
        for (int i = 0; i < 5; i++) {
            share(a, 8, leaver, 8);
            share(leaver, 8, c, 8);
            share(a, 8, c, 8);
        }
        syncService.sync();
        assertThat(rowsOf(a, leaver, c)).hasSize(6);

        withdrawalService.withdraw(leaver.getId(), "password-1");

        assertThat(rowsOf(a, leaver, c).keySet()).containsExactlyInAnyOrder(key(a, c), key(c, a));
        syncService.sync();
        assertThat(rowsOf(a, leaver, c).keySet()).containsExactlyInAnyOrder(key(a, c), key(c, a));
    }

    @Test
    void 관리자가_수동으로_실행하면_실행_기록에_사용자와_쌍_수가_남는다() throws Exception {
        User a = user("manual-a");
        User b = user("manual-b");
        for (int i = 0; i < 5; i++) {
            share(a, 8, b, 9);
        }
        User admin = user("manual-admin");
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin.getId());
        String bearer = "Bearer " + jwtUtil.createJwtToken(admin.getId());

        JsonNode started = json(mockMvc.perform(post(RUNS).header(HttpHeaders.AUTHORIZATION, bearer))
                .andExpect(status().isAccepted()));
        JsonNode run = awaitFinished(started.get("runId").asLong(), bearer);

        assertThat(run.get("status").asText()).isEqualTo("SUCCEEDED");
        assertThat(run.get("trigger").asText()).isEqualTo("MANUAL");
        assertThat(run.get("result").get("pairs").asInt()).isGreaterThanOrEqualTo(1);
        assertThat(run.get("summary").asText()).startsWith("점수가 있는 사용자 ");
        assertThat(rowsOf(a, b).keySet()).containsExactlyInAnyOrder(key(a, b), key(b, a));
    }

    @Test
    void 계산이_잡은_잠금은_다른_계산과_탈퇴_정리를_기다리게_하고_읽기는_막지_않는다() throws Exception {
        User a = user("lock-a");
        User b = user("lock-b");
        for (int i = 0; i < 5; i++) {
            share(a, 8, b, 8);
        }
        syncService.sync();

        CountDownLatch locked = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        ExecutorService executor = Executors.newSingleThreadExecutor();
        Future<?> rebuilding = executor.submit(() -> transactionTemplate.executeWithoutResult(status -> {
            tasteMatchRepository.lockNeighborsForRebuild();
            locked.countDown();
            awaitQuietly(release);
        }));
        try {
            assertThat(locked.await(5, TimeUnit.SECONDS)).isTrue();

            assertThat(rowsOf(a, b)).hasSize(2);
            assertThatThrownBy(() -> withLockTimeout(() -> tasteMatchRepository.deleteNeighborsOf(a.getId())))
                    .hasMessageContaining("lock timeout");
            assertThatThrownBy(() -> withLockTimeout(tasteMatchRepository::lockNeighborsForRebuild))
                    .hasMessageContaining("lock timeout");
        } finally {
            release.countDown();
            rebuilding.get(5, TimeUnit.SECONDS);
            executor.shutdown();
        }
        assertThat(rowsOf(a, b)).hasSize(2);
    }

    // 기다림을 짧게 끊어 실패로 확인. SET LOCAL이라 연결 풀에 설정이 남지 않음
    private void withLockTimeout(Runnable action) {
        transactionTemplate.executeWithoutResult(status -> {
            jdbc.execute("SET LOCAL lock_timeout = '300ms'");
            action.run();
        });
    }

    private static void awaitQuietly(CountDownLatch latch) {
        try {
            latch.await(10, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private Map<String, Map<String, Object>> rowsOf(User... users) {
        String ids = List.of(users).stream().map(user -> String.valueOf(user.getId()))
                .collect(Collectors.joining(","));
        return jdbc.queryForList("""
                SELECT user_id, neighbor_id, overlap_count, gap_half, match_percent, rank_score
                FROM taste_neighbors
                WHERE user_id IN (%s) OR neighbor_id IN (%s)
                """.formatted(ids, ids)).stream()
                .collect(Collectors.toMap(row -> row.get("user_id") + "->" + row.get("neighbor_id"), row -> {
                    Map<String, Object> values = new HashMap<>(row);
                    values.put("match_percent", ((Number) row.get("match_percent")).intValue());
                    return values;
                }));
    }

    private static String key(User from, User to) {
        return from.getId() + "->" + to.getId();
    }

    private JsonNode awaitFinished(long runId, String bearer) throws Exception {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(10));
        while (true) {
            JsonNode run = json(mockMvc.perform(get("/api/admin/jobs/runs/" + runId)
                    .header(HttpHeaders.AUTHORIZATION, bearer)).andExpect(status().isOk()));
            if (!"RUNNING".equals(run.get("status").asText()) || Instant.now().isAfter(deadline)) {
                return run;
            }
            Thread.sleep(50);
        }
    }

    private JsonNode json(ResultActions actions) throws Exception {
        return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString());
    }

    // 두 사람이 모두 평가한 새 아티스트의 곡 하나. 곡 번호를 돌려줌
    private long share(User first, int firstHalf, User second, int secondHalf) {
        long songId = song();
        review(first, songId, firstHalf);
        review(second, songId, secondHalf);
        return songId;
    }

    private User user(String prefix) {
        User user = userRepository.save(new User(prefix + "-" + IDS.incrementAndGet(), "encoded"));
        userIds.add(user.getId());
        return user;
    }

    private long song() {
        long itunesArtistId = IDS.incrementAndGet();
        long id = jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count, genre)
                VALUES (?, '곡', ?, ?, 2020, 0, 0, 0, 'Alternative') RETURNING id
                """, Long.class, IDS.incrementAndGet(), "가수 " + itunesArtistId, itunesArtistId);
        songIds.add(id);
        return id;
    }

    private void review(User user, long songId, int ratingHalf) {
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) "
                + "VALUES (?, ?, ?, LOCALTIMESTAMP, 0)", user.getId(), songId, ratingHalf);
    }
}
