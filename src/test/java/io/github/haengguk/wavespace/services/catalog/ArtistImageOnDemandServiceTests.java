package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.ArtistMediaProperties;
import io.github.haengguk.wavespace.models.Artist;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Duration;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ArtistImageOnDemandServiceTests {

    private final ArtistImageSyncService syncService = mock(ArtistImageSyncService.class);
    private final CountDownLatch release = new CountDownLatch(1);
    private ArtistImageOnDemandService service;

    @BeforeEach
    void setUp() {
        when(syncService.canCollect()).thenReturn(true);
        when(syncService.needsCollection(any())).thenReturn(true);
        // 작업자가 첫 아티스트를 붙잡고 있게 해 큐·중복 동작을 결정적으로 확인
        when(syncService.syncArtist(any())).thenAnswer(invocation -> {
            release.await(5, TimeUnit.SECONDS);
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

        verify(syncService, timeout(1000).times(1)).syncArtist(1L);
    }

    @Test
    void 큐가_가득_차면_거절하고_정기_배치에_맡긴다() {
        assertThat(service.request(artist(1L))).isTrue();
        verify(syncService, timeout(1000)).syncArtist(1L);
        assertThat(service.request(artist(2L))).isTrue();

        assertThat(service.request(artist(3L))).isFalse();
    }

    @Test
    void 수집을_마친_아티스트는_쿨다운_동안_다시_넣지_않는다() {
        release.countDown();
        Artist artist = artist(1L);
        assertThat(service.request(artist)).isTrue();
        verify(syncService, timeout(1000)).syncArtist(1L);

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
        verify(syncService, never()).syncArtist(any());
    }
}
