package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.DigPoolProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;

class ArtistDigTrackOnDemandServiceTests {

    private final ArtistDigTrackSyncService syncService = mock(ArtistDigTrackSyncService.class);
    private ArtistDigTrackOnDemandService onDemand;

    @AfterEach
    void tearDown() {
        if (onDemand != null) {
            onDemand.shutdown();
        }
    }

    @Test
    void 별점_4점_이상이면_큐에_넣고_미만이면_무시한다() {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true));

        assertThat(onDemand.requestForRating(11L, "낮은 가수", new BigDecimal("3.5"))).isFalse();
        assertThat(onDemand.requestForRating(12L, "높은 가수", new BigDecimal("4.0"))).isTrue();

        verify(syncService, timeout(2_000)).collectForSeed(12L, "높은 가수");
        verify(syncService, after(200).never()).collectForSeed(11L, "낮은 가수");
    }

    @Test
    void 같은_아티스트는_쿨다운_안에_다시_수집하지_않는다() {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(true));

        assertThat(onDemand.request(21L, "가수")).isTrue();
        verify(syncService, timeout(2_000)).collectForSeed(21L, "가수");

        assertThat(onDemand.request(21L, "가수")).isFalse();
    }

    @Test
    void 꺼져_있거나_아티스트를_모르면_요청하지_않는다() {
        onDemand = new ArtistDigTrackOnDemandService(syncService, properties(false));
        assertThat(onDemand.requestForRating(31L, "가수", new BigDecimal("5.0"))).isFalse();

        ArtistDigTrackOnDemandService enabled = new ArtistDigTrackOnDemandService(syncService, properties(true));
        try {
            assertThat(enabled.requestForRating(null, "가수", new BigDecimal("5.0"))).isFalse();
        } finally {
            enabled.shutdown();
        }
        verify(syncService, after(200).never()).collectForSeed(any(), any());
    }

    private static DigPoolProperties properties(boolean onDemandEnabled) {
        return new DigPoolProperties("0 15 5 * * *", 30, 30, 10, 10, 60, Duration.ofDays(30), Duration.ofDays(14),
                onDemandEnabled, Duration.ofMinutes(10), 100, 100, true);
    }
}
