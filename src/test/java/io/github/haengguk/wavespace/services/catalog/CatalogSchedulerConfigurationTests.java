package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogConfig;
import io.github.haengguk.wavespace.config.CatalogSyncProperties;
import io.github.haengguk.wavespace.config.DigPoolProperties;
import io.github.haengguk.wavespace.config.ReleaseSyncProperties;
import io.github.haengguk.wavespace.config.SchedulingConfig;
import io.github.haengguk.wavespace.services.AvatarOrphanCleanupService;
import io.github.haengguk.wavespace.services.SongVersionService;
import io.github.haengguk.wavespace.services.TasteNeighborSyncService;
import io.github.haengguk.wavespace.services.WeeklyDigService;
import io.github.haengguk.wavespace.services.jobs.JobRunHeartbeat;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunWriter;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import io.github.haengguk.wavespace.services.concert.ConcertSyncService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CatalogSchedulerConfigurationTests {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(CatalogConfig.class, CatalogScheduler.class)
            .withBean(CatalogSyncService.class, () -> mock(CatalogSyncService.class))
            .withBean(ArtistImageSyncService.class, () -> mock(ArtistImageSyncService.class))
            .withBean(ArtistDigTrackSyncService.class, () -> mock(ArtistDigTrackSyncService.class))
            .withBean(CatalogExpandService.class, () -> mock(CatalogExpandService.class))
            .withBean(ReleaseSyncService.class, () -> mock(ReleaseSyncService.class))
            .withBean(ConcertSyncService.class, () -> mock(ConcertSyncService.class))
            .withBean(AvatarOrphanCleanupService.class, () -> mock(AvatarOrphanCleanupService.class))
            .withBean(WeeklyDigService.class, () -> mock(WeeklyDigService.class))
            .withBean(TasteNeighborSyncService.class, () -> mock(TasteNeighborSyncService.class))
            .withBean(SongVersionService.class, () -> mock(SongVersionService.class))
            .withBean(JobRunners.class)
            .withBean(JobRunRecorder.class, () -> new JobRunRecorder(startingWriter(),
                    mock(JobRunHeartbeat.class)));

    @Test
    void 설정이_없으면_배치와_스케줄링이_켜지지_않는다() {
        runner.run(context -> {
            assertThat(context).doesNotHaveBean(CatalogScheduler.class);
            assertThat(context).doesNotHaveBean(ScheduledAnnotationBeanPostProcessor.class);
        });
    }

    @Test
    void enabled가_false이면_배치가_켜지지_않는다() {
        runner.withPropertyValues("app.catalog.sync.enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(CatalogScheduler.class));
    }

    @Test
    void enabled가_true일_때만_스케줄러가_등록된다() {
        runner.withUserConfiguration(SchedulingConfig.class)
                .withPropertyValues("app.catalog.sync.enabled=true")
                .run(context -> {
                    assertThat(context).hasSingleBean(CatalogScheduler.class);
                    assertThat(context).hasSingleBean(ScheduledAnnotationBeanPostProcessor.class);
                });
    }

    @Test
    void 속성_기본값은_꺼짐과_KR_US이다() {
        runner.run(context -> {
            var properties = context.getBean(CatalogSyncProperties.class);
            assertThat(properties.enabled()).isFalse();
            assertThat(properties.countries()).containsExactly("KR", "US");
            assertThat(properties.minInterval()).isEqualTo(java.time.Duration.ofSeconds(3));
        });
    }

    @Test
    void 신보_수집은_기본으로_꺼져_있어_예약_시각이_와도_부르지_않는다() {
        runner.withPropertyValues("app.catalog.sync.enabled=true")
                .run(context -> {
                    ReleaseSyncProperties properties = context.getBean(ReleaseSyncProperties.class);
                    assertThat(properties.enabled()).isFalse();
                    assertThat(properties.cron()).isEqualTo("0 45 4 * * *");
                    assertThat(properties.maxArtists()).isEqualTo(120);
                    assertThat(properties.windowDays()).isEqualTo(60);

                    context.getBean(CatalogScheduler.class).syncReleases();

                    verify(context.getBean(ReleaseSyncService.class), never()).sync();
                });
    }

    @Test
    void 신보_수집을_켜면_예약_실행이_수집을_부른다() {
        runner.withPropertyValues("app.catalog.sync.enabled=true", "app.catalog.releases.enabled=true")
                .run(context -> {
                    context.getBean(CatalogScheduler.class).syncReleases();

                    verify(context.getBean(ReleaseSyncService.class)).sync();
                });
    }

    @Test
    void 곡_풀_확장은_카탈로그_배치와_함께_켰을_때만_예약_실행이_수집을_부른다() {
        runner.withPropertyValues("app.catalog.sync.enabled=true")
                .run(context -> {
                    context.getBean(CatalogScheduler.class).expandCatalog();

                    verify(context.getBean(CatalogExpandService.class), never()).expand();
                });
        runner.withPropertyValues("app.catalog.sync.enabled=true", "app.catalog.expand.enabled=true")
                .run(context -> {
                    context.getBean(CatalogScheduler.class).expandCatalog();

                    verify(context.getBean(CatalogExpandService.class)).expand();
                });
        runner.withPropertyValues("app.catalog.expand.enabled=true")
                .run(context -> assertThat(context).doesNotHaveBean(CatalogScheduler.class));
        runner.withPropertyValues("app.catalog.expand.max-artists=20000")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void 디깅_대표곡_수집은_사진_수집_뒤_05시_15분에_예약되고_예약_실행이_수집을_부른다() {
        runner.withPropertyValues("app.catalog.sync.enabled=true")
                .run(context -> {
                    DigPoolProperties properties = context.getBean(DigPoolProperties.class);
                    assertThat(properties.cron()).isEqualTo("0 15 5 * * *");
                    assertThat(properties.maxArtists()).isEqualTo(60);
                    assertThat(properties.onDemandEnabled()).isTrue();

                    context.getBean(CatalogScheduler.class).syncDigPool();

                    verify(context.getBean(ArtistDigTrackSyncService.class)).syncPool();
                });
    }

    private static JobRunWriter startingWriter() {
        JobRunWriter writer = mock(JobRunWriter.class);
        when(writer.start(any(), any(), any())).thenReturn(Optional.of(1L));
        return writer;
    }
}
