package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.DigFeedbackRequestDto;
import io.github.haengguk.wavespace.dto.DigFeedbackResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.models.DigAction;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

// 같은 곡을 동시에 판단해도 유니크 충돌로 실패하지 않고, 되돌리기와 평가가 겹쳐도 평가 기록이 남는지 확인
@PostgreSqlIntegrationTest
class DigFeedbackConcurrencyIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 950);
    private static final DigFeedbackRequestDto SAVE =
            new DigFeedbackRequestDto(DigAction.SAVE, DigSource.CHART, null, null, null, null);
    private static final DigFeedbackRequestDto RATE =
            new DigFeedbackRequestDto(DigAction.RATE, DigSource.CHART, null, null, null, null);

    @Autowired
    private DigFeedbackService feedbackService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbc;

    private final List<Long> createdUsers = new ArrayList<>();

    // 같은 컨테이너의 다른 통합 테스트가 곡·사용자를 통째로 지우므로, 그 정리가 모르는 판단은 직접 삭제
    @AfterEach
    void tearDown() {
        for (Long userId : createdUsers) {
            jdbc.update("DELETE FROM dig_feedback WHERE user_id = ?", userId);
        }
    }

    @Test
    void 같은_곡을_동시에_여러_번_담아도_판단은_한_줄만_남는다() throws Exception {
        User me = user("dig-race-");
        long songId = song();
        long track = trackIdOf(songId);

        List<DigFeedbackResponseDto> responses = runTogether(8, () -> feedbackService.save(me.getId(), track, SAVE));

        assertThat(responses).hasSize(8).allMatch(response -> response.action() == DigAction.SAVE);
        assertThat(count("dig_feedback", me, songId)).isEqualTo(1);
        assertThat(count("listen_later", me, songId)).isZero();
    }

    @Test
    void 담기를_되돌리는_사이_평가가_들어와도_평가_기록은_지워지지_않는다() throws Exception {
        User me = user("dig-race-rate-");
        List<Long> songs = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            songs.add(song());
        }

        for (long songId : songs) {
            long track = trackIdOf(songId);
            jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) "
                    + "VALUES (?, ?, 8, LOCALTIMESTAMP, 0)", me.getId(), songId);
            feedbackService.save(me.getId(), track, SAVE);
            runTogether(2, new Callable<>() {
                private final AtomicLong turn = new AtomicLong();

                @Override
                public Object call() {
                    if (turn.getAndIncrement() == 0) {
                        return feedbackService.save(me.getId(), track, RATE);
                    }
                    try {
                        feedbackService.undo(me.getId(), track);
                        return "undone";
                    } catch (BusinessException rated) {
                        return "blocked";
                    }
                }
            });
        }

        for (long songId : songs) {
            assertThat(jdbc.queryForObject(
                    "SELECT COUNT(*) FROM dig_feedback WHERE user_id = ? AND song_id = ? AND action = 'RATE'",
                    Integer.class, me.getId(), songId)).isEqualTo(1);
        }
    }

    private User user(String prefix) {
        User user = userRepository.save(new User(prefix + IDS.incrementAndGet(), "encoded"));
        createdUsers.add(user.getId());
        return user;
    }

    // 모든 작업이 한꺼번에 출발하도록 맞춘 뒤 결과를 모음. 하나라도 예외면 테스트 실패
    private <T> List<T> runTogether(int count, Callable<T> task) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(count);
        CountDownLatch ready = new CountDownLatch(count);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<T>> futures = new ArrayList<>();
            for (int i = 0; i < count; i++) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    start.await();
                    return task.call();
                }));
            }
            ready.await(5, TimeUnit.SECONDS);
            start.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> future : futures) {
                results.add(future.get(30, TimeUnit.SECONDS));
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }

    private long song() {
        return jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, release_year, like_count, average_rating,
                                   review_count)
                VALUES (?, '동시 판단 곡', '가수', 2020, 0, 0, 0) RETURNING id
                """, Long.class, IDS.incrementAndGet());
    }

    private long trackIdOf(long songId) {
        return jdbc.queryForObject("SELECT itunes_track_id FROM songs WHERE id = ?", Long.class, songId);
    }

    private int count(String table, User user, long songId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE user_id = ? AND song_id = ?",
                Integer.class, user.getId(), songId);
    }
}
