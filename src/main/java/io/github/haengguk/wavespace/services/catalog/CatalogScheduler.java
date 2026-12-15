package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.config.ReleaseSyncProperties;
import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import io.github.haengguk.wavespace.services.jobs.JobRunners;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

// 더미 데이터를 만드는 DataInitializer와 별개로, app.catalog.sync.enabled=true일 때만 만들어진다.
// 예외는 JobRunRecorder가 받아 실패 기록으로 남김
@Component
@ConditionalOnProperty(name = "app.catalog.sync.enabled", havingValue = "true")
public class CatalogScheduler {

    private final JobRunRecorder recorder;
    private final JobRunners runners;
    private final ReleaseSyncProperties releaseProperties;
    private final CatalogExpandProperties expandProperties;

    public CatalogScheduler(JobRunRecorder recorder, JobRunners runners, ReleaseSyncProperties releaseProperties,
            CatalogExpandProperties expandProperties) {
        this.recorder = recorder;
        this.runners = runners;
        this.releaseProperties = releaseProperties;
        this.expandProperties = expandProperties;
    }

    // 03:00 DB 백업 전에 끝나도록 새벽 작업 가운데 가장 먼저
    @Scheduled(cron = "${app.catalog.expand.cron:0 0 2 * * *}", zone = "${app.catalog.sync.zone:Asia/Seoul}")
    public void expandCatalog() {
        if (!expandProperties.enabled()) {
            return;
        }
        run(Job.CATALOG_EXPAND);
    }

    @Scheduled(cron = "${app.catalog.sync.chart-cron:0 0 4 * * *}", zone = "${app.catalog.sync.zone:Asia/Seoul}")
    public void syncCharts() {
        run(Job.CHART_SYNC);
    }

    @Scheduled(cron = "${app.catalog.sync.revalidate-cron:0 30 4 * * *}",
            zone = "${app.catalog.sync.zone:Asia/Seoul}")
    public void revalidate() {
        run(Job.CATALOG_REVALIDATE);
    }

    // 차트 동기화 뒤에 실행해야 오늘 차트에 든 아티스트가 순회 대상에 들어감
    @Scheduled(cron = "${app.catalog.releases.cron:0 45 4 * * *}", zone = "${app.catalog.sync.zone:Asia/Seoul}")
    public void syncReleases() {
        if (!releaseProperties.enabled()) {
            return;
        }
        run(Job.RELEASE_SYNC);
    }

    @Scheduled(cron = "${app.catalog.sync.artist-image-cron:0 0 5 * * *}",
            zone = "${app.catalog.sync.zone:Asia/Seoul}")
    public void syncArtistImages() {
        run(Job.ARTIST_IMAGE_SYNC);
    }

    // 사진 수집이 채운 MBID로 비슷한 아티스트 연결까지 이어 가도록 사진 수집 뒤
    @Scheduled(cron = "${app.dig.pool.cron:0 15 5 * * *}", zone = "${app.catalog.sync.zone:Asia/Seoul}")
    public void syncDigPool() {
        run(Job.DIG_POOL_SYNC);
    }

    private void run(Job job) {
        recorder.run(job, JobTrigger.SCHEDULE, null, runners.body(job));
    }
}
