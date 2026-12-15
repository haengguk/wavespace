package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.services.TasteNeighborSyncService;
import io.github.haengguk.wavespace.services.catalog.AlbumReleaseBackfillService.BackfillResult;
import io.github.haengguk.wavespace.services.catalog.ArtistImageSyncService;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService;
import io.github.haengguk.wavespace.services.catalog.ReleaseSyncService.ReleaseSyncResult;
import io.github.haengguk.wavespace.services.concert.ConcertSyncService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;

import static org.assertj.core.api.Assertions.assertThat;

class JobOutcomesTests {

    @Test
    void 차트는_실패_수로_성공_부분_실패를_가른다() {
        assertThat(JobOutcomes.charts(new CatalogSyncService.SyncResult(4, 0, null)).status())
                .isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(JobOutcomes.charts(new CatalogSyncService.SyncResult(3, 1, null)).status())
                .isEqualTo(JobRunStatus.PARTIAL);
        JobOutcome failed = JobOutcomes.charts(new CatalogSyncService.SyncResult(0, 4, null));
        assertThat(failed.status()).isEqualTo(JobRunStatus.FAILED);
        assertThat(failed.summary()).isEqualTo("성공 0개, 실패 4개");
        assertThat(failed.result()).containsEntry("failedCharts", 4);
    }

    @Test
    void 취향_이웃_계산은_사용자_수와_쌍_수를_남긴다() {
        JobOutcome outcome = JobOutcomes.tasteNeighbors(new TasteNeighborSyncService.SyncResult(12, 30));

        assertThat(outcome.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(outcome.summary()).isEqualTo("점수가 있는 사용자 12명, 이웃 30쌍");
        assertThat(outcome.result()).containsEntry("users", 12).containsEntry("pairs", 30);
    }

    @Test
    void 건너뛴_실행은_사유를_요약으로_남긴다() {
        JobOutcome outcome = JobOutcomes.charts(new CatalogSyncService.SyncResult(0, 0, "이미 실행 중이라 건너뜀"));

        assertThat(outcome.status()).isEqualTo(JobRunStatus.SKIPPED);
        assertThat(outcome.summary()).isEqualTo("이미 실행 중이라 건너뜀");
        assertThat(outcome.result()).isNull();
    }

    @Test
    void 조회_실패로_도중에_접은_실행은_부분_성공이다() {
        assertThat(JobOutcomes.revalidation(new CatalogSyncService.RevalidationResult(3, 2, 0, true, null)).status())
                .isEqualTo(JobRunStatus.PARTIAL);
        assertThat(JobOutcomes.revalidation(new CatalogSyncService.RevalidationResult(10, 7, 1, false, null))
                .summary()).isEqualTo("호출 10회, 갱신 7곡, 스토어에서 사라진 곡 1곡");
        assertThat(JobOutcomes.artistImages(new ArtistImageSyncService.SyncResult(5, 3, 2, 1, 2, 1, true, null))
                .status()).isEqualTo(JobRunStatus.PARTIAL);
        JobOutcome releases = JobOutcomes.releases(
                new ReleaseSyncResult(new BackfillResult(2, 40), 3, 12, 5, false, null));
        assertThat(releases.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(releases.summary()).isEqualTo("채운 발매일 40개, 차트에서 3개, 아티스트 12명 확인해 5개 저장");
    }

    @Test
    void 공연은_목록_조회가_실패하면_실패다() {
        assertThat(JobOutcomes.concerts(new ConcertSyncService.SyncResult(false, 2, 0, 0, 0, 0, null)).status())
                .isEqualTo(JobRunStatus.FAILED);
        JobOutcome succeeded = JobOutcomes.concerts(new ConcertSyncService.SyncResult(true, 3, 12, 120, 1, 4, null));
        assertThat(succeeded.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(succeeded.summary()).isEqualTo("목록 성공, 신규 3건, 변경 12건, 상세 120건, 상세 없음 1건, 시설 4건");
    }

    @Test
    void 예외는_종류와_HTTP_상태만_남긴다() {
        HttpClientErrorException exception = HttpClientErrorException.create(HttpStatus.TOO_MANY_REQUESTS,
                "Too Many Requests", null, "service-key=secret".getBytes(), null);

        JobOutcome outcome = JobOutcome.failed(exception);

        assertThat(outcome.status()).isEqualTo(JobRunStatus.FAILED);
        assertThat(outcome.error()).isEqualTo("TooManyRequests 429");
        assertThat(JobOutcome.failed(new IllegalStateException("secret")).error()).isEqualTo("IllegalStateException");
    }
}
