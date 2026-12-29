package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.services.SongVersionService;
import io.github.haengguk.wavespace.services.TasteNeighborSyncService;
import io.github.haengguk.wavespace.services.catalog.AlbumReleaseBackfillService.BackfillResult;
import io.github.haengguk.wavespace.services.catalog.ArtistImageSyncService;
import io.github.haengguk.wavespace.services.catalog.CatalogExpandService.ExpandResult;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService.StopReason;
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
    void 같은_곡_묶기는_묶은_수를_남기고_양쪽에_평가한_곡이_있을_때만_그_수를_덧붙인다() {
        JobOutcome outcome = JobOutcomes.songVersions(new SongVersionService.LinkResult(3_000, 12, 0));

        assertThat(outcome.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(outcome.summary()).isEqualTo("곡 3000개 확인, 12곡을 같은 곡과 묶음");
        assertThat(outcome.result()).containsEntry("checked", 3_000).containsEntry("linked", 12)
                .containsEntry("conflicts", 0);
        assertThat(JobOutcomes.songVersions(new SongVersionService.LinkResult(3_000, 12, 1)).summary())
                .isEqualTo("곡 3000개 확인, 12곡을 같은 곡과 묶음 · 한 사람이 양쪽에 평가해 묶지 않은 곡 1개");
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
        assertThat(JobOutcomes.revalidation(new CatalogSyncService.RevalidationResult(3, 2, 0, 0, 0, 0,
                        StopReason.LOOKUP_FAILED, null))
                .status())
                .isEqualTo(JobRunStatus.PARTIAL);
        assertThat(JobOutcomes.revalidation(new CatalogSyncService.RevalidationResult(10, 7, 1, 0, 0, 0, null, null))
                .summary()).isEqualTo("호출 10회, 갱신 7곡, 스토어에서 사라진 곡 1곡");
        assertThat(JobOutcomes.artistImages(new ArtistImageSyncService.SyncResult(5, 3, 2, 1, 2, 1, true, null))
                .status()).isEqualTo(JobRunStatus.PARTIAL);
        JobOutcome releases = JobOutcomes.releases(
                new ReleaseSyncResult(new BackfillResult(2, 40), 3, 12, 5, false, null));
        assertThat(releases.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(releases.summary()).isEqualTo("채운 발매일 40개, 차트에서 3개, 아티스트 12명 확인해 5개 저장");
    }

    @Test
    void 재검증은_조회_실패와_저장_실패를_구분해_남긴다() {
        JobOutcome lookup = JobOutcomes.revalidation(
                new CatalogSyncService.RevalidationResult(1, 0, 0, 0, 0, 0, StopReason.LOOKUP_FAILED, null));
        JobOutcome save = JobOutcomes.revalidation(
                new CatalogSyncService.RevalidationResult(4, 700, 0, 0, 0, 0, StopReason.SAVE_FAILED, null));
        JobOutcome skipped = JobOutcomes.revalidation(
                new CatalogSyncService.RevalidationResult(9, 1399, 0, 0, 0, 1, null, null));

        assertThat(lookup.summary())
                .isEqualTo("호출 1회, 갱신 0곡, 스토어에서 사라진 곡 0곡 · 조회 실패로 남은 일은 다음 실행에");
        assertThat(save.status()).isEqualTo(JobRunStatus.PARTIAL);
        assertThat(save.summary())
                .isEqualTo("호출 4회, 갱신 700곡, 스토어에서 사라진 곡 0곡 · 저장 실패로 남은 일은 다음 실행에");
        assertThat(skipped.status()).isEqualTo(JobRunStatus.PARTIAL);
        assertThat(skipped.summary())
                .isEqualTo("호출 9회, 갱신 1399곡, 스토어에서 사라진 곡 0곡, 저장 실패로 건너뛴 곡 1곡");
        assertThat(skipped.result()).containsEntry("saveFailed", 1);
    }

    @Test
    void 재검증은_처음_빠진_곡과_되찾은_곡을_남긴다() {
        JobOutcome outcome = JobOutcomes.revalidation(
                new CatalogSyncService.RevalidationResult(9, 1589, 11, 12, 1, 0, null, null));

        assertThat(outcome.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(outcome.summary())
                .isEqualTo("호출 9회, 갱신 1589곡, 스토어에서 사라진 곡 11곡, 처음 빠진 12곡 중 1곡 되찾음");
        assertThat(outcome.result()).containsEntry("missing", 12).containsEntry("recovered", 1);
    }

    @Test
    void 곡_풀_확장은_시간_상한이면_성공이고_조회_실패면_부분_성공이다() {
        JobOutcome done = JobOutcomes.catalogExpand(
                new ExpandResult(12, 30, 410, 300, 271, 88, 2601, 25, 100, 0, 0, 0, false, false, false, null));
        assertThat(done.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(done.summary()).isEqualTo("빈 유사 연결 12개 채움, 피드 30개, 새 후보 410명, "
                + "대표곡 확인 300명 중 271명(국내 88명)에서 2601곡, 제외 25명, 유사 연결 100명");
        assertThat(done.result()).containsEntry("domesticFound", 88).containsEntry("timeLimited", false);

        JobOutcome late = JobOutcomes.catalogExpand(
                new ExpandResult(0, 27, 10, 260, 200, 60, 1900, 10, 0, 3, 40, 100, false, true, false, null));
        assertThat(late.status()).isEqualTo(JobRunStatus.SUCCEEDED);
        assertThat(late.summary())
                .endsWith(" · 시간 상한으로 다음 실행에 넘김(피드 3개, 대표곡 40명, 유사 연결 100명)");

        JobOutcome failed = JobOutcomes.catalogExpand(
                new ExpandResult(0, 5, 0, 0, 0, 0, 0, 0, 0, 25, 300, 0, false, false, true, null));
        assertThat(failed.status()).isEqualTo(JobRunStatus.PARTIAL);
        assertThat(failed.summary()).endsWith(" · 조회 실패로 남은 일은 다음 실행에").doesNotContain("시간 상한");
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
