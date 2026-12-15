package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackOnDemandService;
import io.github.haengguk.wavespace.services.jobs.JobOutcome;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

// 월요일 배치의 대상 선정·보관 정리·실행 기록을 실제 PostgreSQL에서 확인.
// 방문 기록이 있는 회원만 대상이라 테스트마다 방문 기록을 비워 이 클래스의 회원만 대상이 되게 함
@PostgreSqlIntegrationTest
class WeeklyDigBatchIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 620);

    // 주간 디깅 API 테스트와 같은 가짜 구성이라 같은 컨텍스트를 씀
    @MockitoBean
    private ItunesClient itunesClient;
    @MockitoBean
    private ArtistDigTrackOnDemandService digOnDemand;

    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private WeeklyDigService weeklyDigService;
    @Autowired
    private WeeklyDigRepository weeklyDigRepository;
    @Autowired
    private JobRunRecorder recorder;
    @Autowired
    private JobRunners runners;
    @Autowired
    private Clock clock;

    private final List<Long> createdUsers = new ArrayList<>();
    private final AtomicInteger chartRank = new AtomicInteger();

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM chart_entries");
        jdbc.update("DELETE FROM genre_top_tracks");
        jdbc.update("DELETE FROM user_daily_visits");
    }

    @AfterEach
    void tearDown() {
        for (Long userId : createdUsers) {
            jdbc.update("DELETE FROM weekly_digs WHERE user_id = ?", userId);
            jdbc.update("DELETE FROM dig_feedback WHERE user_id = ?", userId);
        }
        jdbc.update("DELETE FROM job_runs WHERE job = 'WEEKLY_DIG'");
    }

    @Test
    void 배치는_최근_방문한_회원의_묶음을_만들고_방문이_오래됐거나_탈퇴_정지된_회원과_이미_만든_회원은_건너뛴다() {
        List<Long> charts = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            charts.add(chartSong("차트 곡 " + i));
        }
        User active = visitor("batch-active", 3);
        User liftedSuspension = visitor("batch-lifted", 1);
        jdbc.update("UPDATE users SET suspended_until = ? WHERE id = ?",
                Timestamp.valueOf(now().minusDays(1)), liftedSuspension.getId());
        // 차트 곡 하나를 최근에 넘겨 후보가 4곡뿐인 회원
        User few = visitor("batch-few", 2);
        jdbc.update("""
                INSERT INTO dig_feedback (user_id, song_id, action, created_at, updated_at)
                VALUES (?, ?, 'SKIP', LOCALTIMESTAMP, LOCALTIMESTAMP)
                """, few.getId(), charts.get(0));
        User stale = visitor("batch-stale", 40);
        User withdrawn = visitor("batch-withdrawn", 1);
        jdbc.update("UPDATE users SET deleted_at = LOCALTIMESTAMP WHERE id = ?", withdrawn.getId());
        User suspended = visitor("batch-suspended", 1);
        jdbc.update("UPDATE users SET suspended_until = ? WHERE id = ?",
                Timestamp.valueOf(now().plusDays(7)), suspended.getId());
        User opened = visitor("batch-opened", 1);
        weeklyDigService.ensureCurrent(opened.getId(), WeeklyDigCreatedBy.OPEN);

        JobOutcome outcome = recorder.run(Job.WEEKLY_DIG, JobTrigger.SCHEDULE, null, runners.body(Job.WEEKLY_DIG));

        assertThat(outcome.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(outcome.result()).containsEntry("users", 3).containsEntry("created", 2)
                .containsEntry("skipped", 1).containsEntry("failed", 0);
        assertThat(createdBy(active)).isEqualTo("BATCH");
        assertThat(createdBy(liftedSuspension)).isEqualTo("BATCH");
        assertThat(createdBy(opened)).isEqualTo("OPEN");
        assertThat(createdBy(few)).isNull();
        assertThat(createdBy(stale)).isNull();
        assertThat(createdBy(withdrawn)).isNull();
        assertThat(createdBy(suspended)).isNull();
        Map<String, Object> run = jdbc.queryForMap("""
                SELECT status, result ->> 'created' AS created FROM job_runs
                WHERE job = 'WEEKLY_DIG' ORDER BY id DESC LIMIT 1
                """);
        assertThat(run).containsEntry("status", "SUCCEEDED").containsEntry("created", "2");
    }

    @Test
    void 이메일_인증을_요구하면_인증_대기_계정은_대상에서_빠지고_대상은_최근_방문_순이다() {
        User pending = visitor("batch-pending", 1);
        User verified = visitor("batch-verified", 5);
        jdbc.update("UPDATE users SET email = ?, email_verified_at = LOCALTIMESTAMP WHERE id = ?",
                "batch-" + verified.getId() + "@example.test", verified.getId());
        LocalDate weekStart = weeklyDigService.currentWeekStart();
        LocalDate visitSince = LocalDate.now(clock).minusDays(30);

        assertThat(weeklyDigRepository.findBatchTargets(weekStart, visitSince, now(), false, 10))
                .containsExactly(pending.getId(), verified.getId());
        assertThat(weeklyDigRepository.findBatchTargets(weekStart, visitSince, now(), true, 10))
                .containsExactly(verified.getId());
    }

    @Test
    void 보관_기간인_12주가_지난_묶음은_배치가_지운다() {
        User me = user("batch-retention");
        LocalDate weekStart = weeklyDigService.currentWeekStart();
        dig(me, weekStart.minusWeeks(12));
        dig(me, weekStart.minusWeeks(13));

        WeeklyDigService.BatchResult result = weeklyDigService.runBatch();

        assertThat(result.purged()).isEqualTo(1);
        assertThat(jdbc.queryForList("SELECT week_start FROM weekly_digs WHERE user_id = ?", Date.class,
                me.getId())).extracting(Date::toLocalDate).containsExactly(weekStart.minusWeeks(12));
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock);
    }

    private User user(String prefix) {
        User user = userRepository.save(new User(prefix + "-" + IDS.incrementAndGet(), "encoded"));
        createdUsers.add(user.getId());
        return user;
    }

    private User visitor(String prefix, int daysAgo) {
        User user = user(prefix);
        jdbc.update("INSERT INTO user_daily_visits (visit_date, user_id) VALUES (?, ?)",
                Date.valueOf(LocalDate.now(clock).minusDays(daysAgo)), user.getId());
        return user;
    }

    private String createdBy(User user) {
        return jdbc.queryForList("SELECT created_by FROM weekly_digs WHERE user_id = ? AND week_start = ?",
                        String.class, user.getId(), Date.valueOf(weeklyDigService.currentWeekStart()))
                .stream().findFirst().orElse(null);
    }

    private long chartSong(String title) {
        long itunesArtistId = IDS.incrementAndGet();
        long id = jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count, genre)
                VALUES (?, ?, ?, ?, 2020, 0, 0, 0, 'Alternative') RETURNING id
                """, Long.class, IDS.incrementAndGet(), title, "가수 " + itunesArtistId, itunesArtistId);
        jdbc.update("""
                INSERT INTO chart_entries (country, chart_type, rank, song_id, fetched_at)
                VALUES ('KR', 'SONGS', ?, ?, LOCALTIMESTAMP)
                """, chartRank.incrementAndGet(), id);
        return id;
    }

    private void dig(User user, LocalDate weekStart) {
        jdbc.update("""
                INSERT INTO weekly_digs (user_id, week_start, created_by, created_at)
                VALUES (?, ?, 'BATCH', LOCALTIMESTAMP)
                """, user.getId(), Date.valueOf(weekStart));
    }
}
