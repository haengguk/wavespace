package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ListenRequestDto;
import io.github.haengguk.wavespace.dto.ReviewRequestDto;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

// 기록 수와 곡·앨범 종류가 늘어도 다이어리 목록의 쿼리 수가 같아야 하는 N+1 방지 확인
@PostgreSqlIntegrationTest
class ListenDiaryQueryCountIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000_000L);
    private static final int PAGE_SIZE = 5;

    @Autowired
    private EntityManagerFactory entityManagerFactory;
    @Autowired
    private ListenService listenService;
    @Autowired
    private ReviewService reviewService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private Statistics statistics;
    private User owner;
    private int dayOffset;

    @BeforeEach
    void setUp() {
        clearData();
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        ItunesLookupStub.stubAnyAlbum(musicSearchService);
        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);
        owner = userRepository.save(new User("diary-owner-" + SEQUENCE.incrementAndGet(), "encoded"));
        dayOffset = 0;
    }

    @AfterEach
    void tearDown() {
        statistics.setStatisticsEnabled(false);
        clearData();
    }

    @Test
    void 다이어리는_기록_수와_무관하게_쿼리_수가_일정하다() {
        // 첫 페이지가 가득 차야 count 쿼리까지 실행되므로 페이지 크기보다 많은 기록으로 비교
        addEntries(PAGE_SIZE + 1);
        long fewer = countQueries();

        addEntries(15);
        long more = countQueries();

        // 사용자 확인, 페이지 본문(곡·앨범 함께), count, 곡 리뷰 묶음, 앨범 리뷰 묶음
        assertThat(fewer).isEqualTo(5);
        assertThat(more).isEqualTo(fewer);
    }

    private long countQueries() {
        statistics.clear();
        listenService.getDiary(owner.getId(), 0, PAGE_SIZE).getContent().forEach(entry -> {
            assertThat(entry.target().title()).isNotBlank();
            assertThat(entry.target().type()).isNotNull();
        });
        return statistics.getPrepareStatementCount();
    }

    // 곡·앨범을 번갈아 기록하고 곡은 리뷰도 함께 남겨 리뷰 조회 경로까지 지남
    private void addEntries(int count) {
        for (int index = 0; index < count; index++) {
            LocalDate date = LocalDate.now(clock).minusDays(dayOffset++);
            long id = SEQUENCE.incrementAndGet();
            if (index % 2 == 0) {
                ReviewRequestDto review = new ReviewRequestDto();
                review.setItunesTrackId(id);
                review.setRating(BigDecimal.valueOf(4));
                review.setComment("감상");
                review.setListenedOn(date);
                reviewService.addReview(review, owner.getId());
            } else {
                listenService.create(owner.getId(), new ListenRequestDto(ReviewTargetType.ALBUM, id, date, false));
            }
        }
    }

    private void clearData() {
        jdbcTemplate.update("DELETE FROM notifications");
        jdbcTemplate.update("DELETE FROM review_comments");
        jdbcTemplate.update("DELETE FROM review_likes");
        jdbcTemplate.update("DELETE FROM activities");
        jdbcTemplate.update("DELETE FROM listens");
        jdbcTemplate.update("DELETE FROM listen_later");
        jdbcTemplate.update("DELETE FROM reviews");
    }
}
