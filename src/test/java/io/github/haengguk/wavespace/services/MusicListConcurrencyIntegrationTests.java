package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.MusicListItemRequestDto;
import io.github.haengguk.wavespace.dto.MusicListRequestDto;
import io.github.haengguk.wavespace.models.ReviewTargetType;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;

@PostgreSqlIntegrationTest
class MusicListConcurrencyIntegrationTests {

    private static final int USER_COUNT = 12;
    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MusicListService musicListService;
    @Autowired
    private MusicListItemService musicListItemService;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private List<User> users;
    private long base;

    @BeforeEach
    void setUp() {
        clearLists();
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        base = SEQUENCE.addAndGet(1_000) * 10;
        users = new ArrayList<>();
        for (int index = 0; index < USER_COUNT; index++) {
            users.add(userRepository.save(new User("list-concurrent-" + base + "-" + index, "password")));
        }
    }

    @AfterEach
    void tearDown() {
        clearLists();
    }

    @Test
    void 여러_사용자가_같은_리스트에_동시에_좋아요를_눌러도_카운터가_어긋나지_않는다() throws Exception {
        long listId = createListWithOneItem(users.get(0));

        runConcurrently(users, user -> musicListService.toggleLike(listId, user.getId()));

        assertThat(likeCount(listId)).isEqualTo(USER_COUNT);
        assertThat(jdbcTemplate.queryForObject("select count(*) from list_likes where list_id = ?", Integer.class,
                listId)).isEqualTo(USER_COUNT);
    }

    @Test
    void 같은_사용자의_동시_좋아요_요청은_중복되지_않고_두_번_눌리면_취소된다() throws Exception {
        long listId = createListWithOneItem(users.get(0));
        User user = users.get(1);

        runConcurrently(List.of(user, user), current -> musicListService.toggleLike(listId, current.getId()));

        assertThat(likeCount(listId)).isZero();
        assertThat(jdbcTemplate.queryForObject("select count(*) from list_likes where list_id = ?", Integer.class,
                listId)).isZero();
    }

    @Test
    void 동시에_항목을_추가해도_위치가_겹치지_않고_개수가_맞는다() throws Exception {
        User author = users.get(0);
        long listId = musicListService.create(author.getId(), new MusicListRequestDto("동시 추가", null, null, null, null)).id();
        List<Long> itunesIds = new ArrayList<>();
        for (int index = 0; index < USER_COUNT; index++) {
            itunesIds.add(base + index + 1);
        }
        AtomicLong cursor = new AtomicLong();

        runConcurrently(users, ignored -> musicListItemService.addItem(listId, author.getId(),
                new MusicListItemRequestDto(ReviewTargetType.SONG, itunesIds.get((int) cursor.getAndIncrement()), null)));

        assertThat(jdbcTemplate.queryForList(
                "select position from list_items where list_id = ? order by position", Integer.class, listId))
                .containsExactly(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12);
        assertThat(jdbcTemplate.queryForObject("select item_count from lists where id = ?", Integer.class, listId))
                .isEqualTo(USER_COUNT);
    }

    @Test
    void 같은_곡을_동시에_추가하면_하나만_들어가고_나머지는_충돌로_거부된다() throws Exception {
        User author = users.get(0);
        long listId = musicListService.create(author.getId(), new MusicListRequestDto("중복 동시 추가", null, null, null, null)).id();
        AtomicLong succeeded = new AtomicLong();

        List<Throwable> failures = runConcurrentlyCollectingFailures(users, ignored -> {
            musicListItemService.addItem(listId, author.getId(),
                    new MusicListItemRequestDto(ReviewTargetType.SONG, base + 1, null));
            succeeded.incrementAndGet();
        });

        assertThat(succeeded.get()).isEqualTo(1);
        assertThat(failures).hasSize(USER_COUNT - 1);
        assertThat(jdbcTemplate.queryForObject("select count(*) from list_items where list_id = ?", Integer.class,
                listId)).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject("select item_count from lists where id = ?", Integer.class, listId))
                .isEqualTo(1);
    }

    private long createListWithOneItem(User author) {
        long listId = musicListService.create(author.getId(), new MusicListRequestDto("동시성 리스트", null, null, null, null)).id();
        musicListItemService.addItem(listId, author.getId(),
                new MusicListItemRequestDto(ReviewTargetType.SONG, base + 500, null));
        return listId;
    }

    private int likeCount(long listId) {
        return jdbcTemplate.queryForObject("select like_count from lists where id = ?", Integer.class, listId);
    }

    private void runConcurrently(List<User> targets, Consumer<User> action) throws Exception {
        List<Throwable> failures = runConcurrentlyCollectingFailures(targets, action);
        if (!failures.isEmpty()) {
            throw new AssertionError("동시 실행 중 예외 발생", failures.get(0));
        }
    }

    private List<Throwable> runConcurrentlyCollectingFailures(List<User> targets, Consumer<User> action)
            throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(targets.size());
        CountDownLatch ready = new CountDownLatch(targets.size());
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        List<Throwable> failures = new ArrayList<>();

        try {
            for (User target : targets) {
                futures.add(executor.submit(() -> {
                    ready.countDown();
                    start.await();
                    action.accept(target);
                    return null;
                }));
            }

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            start.countDown();
            for (Future<?> future : futures) {
                try {
                    future.get(30, TimeUnit.SECONDS);
                } catch (ExecutionException exception) {
                    failures.add(exception.getCause());
                }
            }
        } finally {
            executor.shutdownNow();
        }
        return failures;
    }

    private void clearLists() {
        jdbcTemplate.update("delete from list_comments");
        jdbcTemplate.update("delete from list_likes");
        jdbcTemplate.update("delete from list_items");
        jdbcTemplate.update("delete from activities where list_id is not null");
        jdbcTemplate.update("delete from lists");
    }
}
