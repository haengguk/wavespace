package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.ArtistMediaProperties;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.services.catalog.ArtistImageSyncService.RestOfSync;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ArtistImageOnDemandServiceTests {

    private final ArtistImageSyncService syncService = mock(ArtistImageSyncService.class);
    private final CountDownLatch release = new CountDownLatch(1);
    private final List<Long> collected = new CopyOnWriteArrayList<>();
    private final List<String> events = new CopyOnWriteArrayList<>();
    // 1차 저장 뒤 남은 2차 작업이 있는 아티스트
    private final Map<Long, RestOfSync> rests = new ConcurrentHashMap<>();
    private ArtistImageOnDemandService service;

    @BeforeEach
    void setUp() {
        when(syncService.canCollect()).thenReturn(true);
        when(syncService.needsCollection(any())).thenReturn(true);
        // 작업자가 첫 아티스트를 붙잡고 있게 해 큐·중복 동작을 결정적으로 확인
        when(syncService.syncFirst(any())).thenAnswer(invocation -> {
            Long artistId = invocation.getArgument(0);
            collected.add(artistId);
            events.add("first:" + artistId);
            release.await(5, TimeUnit.SECONDS);
            return Optional.ofNullable(rests.get(artistId));
        });
        when(syncService.syncRest(any())).thenAnswer(invocation -> {
            events.add("rest:" + invocation.<RestOfSync>getArgument(0).artistId());
            return true;
        });
        service = new ArtistImageOnDemandService(syncService, new ArtistMediaProperties(true, Duration.ofMinutes(10), 1));
    }

    @AfterEach
    void tearDown() {
        release.countDown();
        service.shutdown();
    }

    private static Artist artist(long id) {
        Artist artist = new Artist(id, "가수 " + id);
        ReflectionTestUtils.setField(artist, "id", id);
        return artist;
    }

    @Test
    void 수집이_필요하면_큐에_넣고_같은_아티스트는_겹쳐_넣지_않는다() {
        Artist artist = artist(1L);

        assertThat(service.request(artist)).isTrue();
        assertThat(service.request(artist)).isTrue();

        verify(syncService, timeout(1000).times(1)).syncFirst(1L);
    }

    @Test
    void 큐가_가득_차면_거절하고_정기_배치에_맡긴다() {
        assertThat(service.request(artist(1L))).isTrue();
        verify(syncService, timeout(1000)).syncFirst(1L);
        assertThat(service.request(artist(2L))).isTrue();

        assertThat(service.request(artist(3L))).isFalse();
    }

    @Test
    void 수집을_마친_아티스트는_쿨다운_동안_다시_넣지_않는다() {
        release.countDown();
        Artist artist = artist(1L);
        assertThat(service.request(artist)).isTrue();
        verify(syncService, timeout(1000)).syncFirst(1L);

        // 작업이 끝나 수집 중 목록에서 빠질 때까지 대기
        long deadline = System.currentTimeMillis() + 1000;
        while (service.request(artist) && System.currentTimeMillis() < deadline) {
            Thread.onSpinWait();
        }
        assertThat(service.request(artist)).isFalse();
    }

    @Test
    void 꺼져_있거나_수집할_것이_없으면_큐에_넣지_않는다() {
        ArtistImageOnDemandService disabled = new ArtistImageOnDemandService(syncService,
                new ArtistMediaProperties(false, Duration.ofMinutes(10), 1));
        when(syncService.needsCollection(any())).thenReturn(false);

        assertThat(disabled.request(artist(1L))).isFalse();
        assertThat(service.request(artist(2L))).isFalse();
        disabled.shutdown();
        verify(syncService, never()).syncFirst(any());
    }

    @Test
    void 직접_연_아티스트는_먼저_들어온_비슷한_아티스트보다_먼저_수집한다() {
        ArtistImageOnDemandService roomy = roomyService();
        roomy.request(artist(1L));
        verify(syncService, timeout(1000)).syncFirst(1L);

        assertThat(roomy.requestLinked(artist(2L))).isTrue();
        assertThat(roomy.requestLinked(artist(3L))).isTrue();
        assertThat(roomy.request(artist(4L))).isTrue();
        assertThat(roomy.request(artist(5L))).isTrue();
        release.countDown();

        verify(syncService, timeout(1000)).syncFirst(3L);
        assertThat(collected).containsExactly(1L, 4L, 5L, 2L, 3L);
        roomy.shutdown();
    }

    @Test
    void 뒤쪽_줄에서_기다리던_아티스트를_직접_열면_앞_줄로_옮긴다() {
        ArtistImageOnDemandService roomy = roomyService();
        roomy.request(artist(1L));
        verify(syncService, timeout(1000)).syncFirst(1L);

        roomy.requestLinked(artist(2L));
        roomy.requestLinked(artist(3L));
        assertThat(roomy.request(artist(3L))).isTrue();
        release.countDown();

        verify(syncService, timeout(1000)).syncFirst(2L);
        assertThat(collected).containsExactly(1L, 3L, 2L);
        verify(syncService, timeout(1000).times(1)).syncFirst(3L);
        roomy.shutdown();
    }

    @Test
    void 선행_수집은_기다리는_작업이_없을_때만_넣는다() {
        ArtistImageOnDemandService roomy = roomyService();
        roomy.request(artist(1L));
        verify(syncService, timeout(1000)).syncFirst(1L);

        // 진행 중인 수집만 있으면 기다리는 작업은 0개
        assertThat(roomy.prefetch(artist(2L))).isTrue();
        assertThat(roomy.prefetch(artist(3L))).isFalse();
        // 직접 방문은 선행 수집 뒤로 밀리지 않음
        assertThat(roomy.request(artist(4L))).isTrue();
        release.countDown();

        verify(syncService, timeout(1000)).syncFirst(2L);
        assertThat(collected).containsExactly(1L, 4L, 2L);
        roomy.shutdown();
    }

    @Test
    void 큐가_가득_차면_직접_연_아티스트가_마지막_배경_작업의_자리를_가져간다() {
        assertThat(service.request(artist(1L))).isTrue();
        verify(syncService, timeout(1000)).syncFirst(1L);
        assertThat(service.requestLinked(artist(2L))).isTrue();

        assertThat(service.requestLinked(artist(3L))).isFalse();
        assertThat(service.request(artist(4L))).isTrue();
        release.countDown();

        verify(syncService, timeout(1000)).syncFirst(4L);
        verify(syncService, never()).syncFirst(2L);
        // 밀려난 아티스트는 쿨다운 없이 다시 넣을 수 있음
        assertThat(service.requestLinked(artist(2L))).isTrue();
    }

    @Test
    void 배경_작업은_사진을_저장한_뒤_기다리는_직접_방문이_있으면_나머지를_뒤로_미룬다() {
        rests.put(1L, rest(1L));
        rests.put(2L, rest(2L));
        ArtistImageOnDemandService roomy = roomyService();
        roomy.requestLinked(artist(1L));
        verify(syncService, timeout(1000)).syncFirst(1L);

        assertThat(roomy.request(artist(2L))).isTrue();
        release.countDown();

        verify(syncService, timeout(1000).times(2)).syncRest(any());
        assertThat(events).containsExactly("first:1", "first:2", "rest:2", "rest:1");
        roomy.shutdown();
    }

    @Test
    void 미뤄_둔_2차는_뒷_줄_맨_뒤에서_1차를_다시_하지_않고_처리한다() {
        rests.put(1L, rest(1L));
        ArtistImageOnDemandService roomy = roomyService();
        roomy.requestLinked(artist(1L));
        verify(syncService, timeout(1000)).syncFirst(1L);
        roomy.request(artist(2L));
        roomy.requestLinked(artist(3L));
        release.countDown();
        verify(syncService, timeout(1000)).syncRest(any());

        assertThat(events).containsExactly("first:1", "first:2", "first:3", "rest:1");
        verify(syncService, times(1)).syncFirst(1L);
        roomy.shutdown();
    }

    @Test
    void 기다리는_직접_방문이_없거나_직접_방문_자신이면_나머지를_바로_이어서_한다() {
        rests.put(1L, rest(1L));
        rests.put(2L, rest(2L));
        rests.put(3L, rest(3L));
        ArtistImageOnDemandService roomy = roomyService();
        roomy.requestLinked(artist(1L));
        roomy.requestLinked(artist(2L));
        release.countDown();
        verify(syncService, timeout(1000).times(2)).syncRest(any());
        assertThat(events).containsExactly("first:1", "rest:1", "first:2", "rest:2");

        events.clear();
        roomy.request(artist(3L));
        verify(syncService, timeout(1000).times(3)).syncRest(any());
        assertThat(events).containsExactly("first:3", "rest:3");
        roomy.shutdown();
    }

    private static RestOfSync rest(long artistId) {
        return new RestOfSync(artistId, artist(artistId), null);
    }

    private ArtistImageOnDemandService roomyService() {
        return new ArtistImageOnDemandService(syncService, new ArtistMediaProperties(true, Duration.ofMinutes(10), 10));
    }
}
