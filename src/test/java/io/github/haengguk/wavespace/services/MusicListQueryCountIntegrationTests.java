package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.MusicListItemRequestDto;
import io.github.haengguk.wavespace.dto.MusicListRequestDto;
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

import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

// 리스트 수가 늘어도 목록·피드의 쿼리 수가 같아야 하는 N+1 방지 확인
@PostgreSqlIntegrationTest
class MusicListQueryCountIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());
    private static final int PAGE_SIZE = 3;

    @Autowired
    private EntityManagerFactory entityManagerFactory;
    @Autowired
    private MusicListService musicListService;
    @Autowired
    private MusicListItemService musicListItemService;
    @Autowired
    private FeedService feedService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private Statistics statistics;
    private User author;
    private User viewer;
    private long base;

    @BeforeEach
    void setUp() {
        clearLists();
        ItunesLookupStub.stubAnyAlbum(musicSearchService);
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);
        base = SEQUENCE.addAndGet(1_000) * 10;
        author = userRepository.save(new User("list-query-author-" + base, "password"));
        viewer = userRepository.save(new User("list-query-viewer-" + base, "password"));
        jdbcTemplate.update("insert into follows (follower_id, followee_id, created_at) values (?, ?, now())",
                viewer.getId(), author.getId());
    }

    @AfterEach
    void tearDown() {
        clearLists();
        jdbcTemplate.update("delete from follows where follower_id = ?", viewer.getId());
    }

    @Test
    void 공개_리스트_목록은_리스트_수와_무관하게_쿼리_수가_일정하다() {
        createLists(PAGE_SIZE + 1);
        long fewer = countQueries(() -> musicListService.getPublicLists("popular", 0, PAGE_SIZE));

        createLists(PAGE_SIZE * 3);
        long more = countQueries(() -> musicListService.getPublicLists("popular", 0, PAGE_SIZE));

        // 페이지 본문, count, 커버 이미지 일괄 조회
        assertThat(fewer).isEqualTo(3);
        assertThat(more).isEqualTo(fewer);
    }

    @Test
    void 사용자_리스트_목록도_쿼리_수가_일정하다() {
        createLists(PAGE_SIZE + 1);
        long fewer = countQueries(() -> musicListService.getUserLists(author.getId(), viewer.getId(), 0, PAGE_SIZE));

        createLists(PAGE_SIZE * 3);
        long more = countQueries(() -> musicListService.getUserLists(author.getId(), viewer.getId(), 0, PAGE_SIZE));

        assertThat(more).isEqualTo(fewer);
    }

    @Test
    void 곡_상세의_담긴_리스트도_쿼리_수가_일정하다() {
        createLists(2);
        long songItunesId = base + 1;
        long fewer = countQueries(() -> musicListService.getListsBySong(findSongId(songItunesId), 20));

        createLists(10);
        long more = countQueries(() -> musicListService.getListsBySong(findSongId(songItunesId), 20));

        assertThat(more).isEqualTo(fewer);
    }

    @Test
    void 피드의_리스트_활동은_개수와_무관하게_쿼리_수가_일정하다() {
        createLists(2);
        long fewer = countQueries(() -> feedService.getFeed(viewer.getId(), null, 20));

        createLists(10);
        long more = countQueries(() -> feedService.getFeed(viewer.getId(), null, 20));

        assertThat(more).isEqualTo(fewer);
    }

    private long findSongId(long itunesTrackId) {
        return jdbcTemplate.queryForObject("select id from songs where itunes_track_id = ?", Long.class,
                itunesTrackId);
    }

    private void createLists(int count) {
        for (int index = 0; index < count; index++) {
            long listId = musicListService.create(author.getId(),
                    new MusicListRequestDto("쿼리 수 리스트 " + SEQUENCE.incrementAndGet(), null, null, null, null)).id();
            musicListItemService.addItem(listId, author.getId(),
                    new MusicListItemRequestDto(ReviewTargetType.SONG, base + 1, null));
            for (int item = 0; item < 5; item++) {
                musicListItemService.addItem(listId, author.getId(),
                        new MusicListItemRequestDto(ReviewTargetType.ALBUM, base + 100 + item, null));
            }
        }
    }

    private long countQueries(Runnable action) {
        statistics.clear();
        action.run();
        return statistics.getPrepareStatementCount();
    }

    private void clearLists() {
        jdbcTemplate.update("delete from list_comments");
        jdbcTemplate.update("delete from list_likes");
        jdbcTemplate.update("delete from list_items");
        jdbcTemplate.update("delete from activities where list_id is not null");
        jdbcTemplate.update("delete from lists");
    }
}
