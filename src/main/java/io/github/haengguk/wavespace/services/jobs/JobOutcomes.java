package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.models.JobRunStatus;
import io.github.haengguk.wavespace.services.AvatarOrphanCleanupService;
import io.github.haengguk.wavespace.services.SongVersionService;
import io.github.haengguk.wavespace.services.TasteNeighborSyncService;
import io.github.haengguk.wavespace.services.WeeklyDigService;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackSyncService;
import io.github.haengguk.wavespace.services.catalog.ArtistImageSyncService;
import io.github.haengguk.wavespace.services.catalog.CatalogExpandService.ExpandResult;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService.StopReason;
import io.github.haengguk.wavespace.services.catalog.ReleaseSyncService.ReleaseSyncResult;
import io.github.haengguk.wavespace.services.concert.ConcertSyncService;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;

// 서비스 결과 레코드를 실행 기록 상태로 옮김. summary 문구는 각 서비스의 완료 로그와 같음
public final class JobOutcomes {

    private static final String LEFT_BY_LOOKUP_FAILURE = " · 조회 실패로 남은 일은 다음 실행에";
    private static final String LEFT_BY_SAVE_FAILURE = " · 저장 실패로 남은 일은 다음 실행에";

    private JobOutcomes() {
    }

    public static JobOutcome charts(CatalogSyncService.SyncResult result) {
        if (result.skipReason() != null) {
            return JobOutcome.skipped(result.skipReason());
        }
        JobRunStatus status = result.failedCharts() == 0 ? JobRunStatus.SUCCEEDED
                : result.succeededCharts() == 0 ? JobRunStatus.FAILED
                : JobRunStatus.PARTIAL;
        return JobOutcome.of(status,
                "성공 %d개, 실패 %d개".formatted(result.succeededCharts(), result.failedCharts()),
                map("succeededCharts", result.succeededCharts(), "failedCharts", result.failedCharts()));
    }

    public static JobOutcome revalidation(CatalogSyncService.RevalidationResult result) {
        if (result.skipReason() != null) {
            return JobOutcome.skipped(result.skipReason());
        }
        String summary = "호출 %d회, 갱신 %d곡, 스토어에서 사라진 곡 %d곡"
                .formatted(result.calls(), result.updated(), result.unavailable());
        if (result.missing() > 0) {
            summary += ", 처음 빠진 %d곡 중 %d곡 되찾음".formatted(result.missing(), result.recovered());
        }
        if (result.saveFailed() > 0) {
            summary += ", 저장 실패로 건너뛴 곡 %d곡".formatted(result.saveFailed());
        }
        if (result.stopReason() != null) {
            summary += result.stopReason() == StopReason.SAVE_FAILED ? LEFT_BY_SAVE_FAILURE : LEFT_BY_LOOKUP_FAILURE;
        }
        return JobOutcome.of(status(result.stopReason() != null || result.saveFailed() > 0), summary,
                map("calls", result.calls(), "updated", result.updated(), "unavailable", result.unavailable(),
                        "missing", result.missing(), "recovered", result.recovered(),
                        "saveFailed", result.saveFailed()));
    }

    public static JobOutcome releases(ReleaseSyncResult result) {
        if (result.skipReason() != null) {
            return JobOutcome.skipped(result.skipReason());
        }
        String summary = "채운 발매일 %d개, 차트에서 %d개, 아티스트 %d명 확인해 %d개 저장".formatted(
                result.backfill().filled(), result.chartAdded(), result.artistsChecked(), result.artistAdded());
        return JobOutcome.of(status(result.interrupted()), interrupted(summary, result.interrupted()),
                map("backfillCalls", result.backfill().calls(), "backfillFilled", result.backfill().filled(),
                        "chartAdded", result.chartAdded(), "artistsChecked", result.artistsChecked(),
                        "artistAdded", result.artistAdded()));
    }

    public static JobOutcome artistImages(ArtistImageSyncService.SyncResult result) {
        if (result.skipReason() != null) {
            return JobOutcome.skipped(result.skipReason());
        }
        String summary = "확인 %d명, 사진 %d명, 없음 %d명, MBID %d명, 배경 %d명, Fanart.tv %d명".formatted(
                result.checked(), result.found(), result.none(), result.withMusicbrainzId(), result.banners(),
                result.fanart());
        return JobOutcome.of(status(result.interrupted()), interrupted(summary, result.interrupted()),
                map("checked", result.checked(), "found", result.found(), "none", result.none(),
                        "withMusicbrainzId", result.withMusicbrainzId(), "banners", result.banners(),
                        "fanart", result.fanart()));
    }

    public static JobOutcome digPool(ArtistDigTrackSyncService.SyncResult result) {
        if (result.skipReason() != null) {
            return JobOutcome.skipped(result.skipReason());
        }
        String summary = ("시드 %d명(새 등록 %d명), MBID 확인 %d명, 비슷한 아티스트 수집 %d명, "
                + "대표곡 확인 %d명 중 %d명에서 %d곡, 장르 인기곡 %d개 장르 %d곡")
                .formatted(result.seeds(), result.registered(), result.mediaChecked(), result.similarChecked(),
                        result.artistsChecked(), result.artistsFound(), result.tracks(),
                        result.genresUpdated(), result.genreTracks());
        return JobOutcome.of(status(result.interrupted()), interrupted(summary, result.interrupted()),
                map("seeds", result.seeds(), "registered", result.registered(),
                        "mediaChecked", result.mediaChecked(), "similarChecked", result.similarChecked(),
                        "artistsChecked", result.artistsChecked(), "artistsFound", result.artistsFound(),
                        "tracks", result.tracks(), "genresUpdated", result.genresUpdated(),
                        "genreTracks", result.genreTracks()));
    }

    // 시간 상한으로 남긴 일은 정상 동작이라 성공. 호출 실패만 PARTIAL로 세야 배치가 중단된 실행을 가려낼 수 있음
    public static JobOutcome catalogExpand(ExpandResult result) {
        if (result.skipReason() != null) {
            return JobOutcome.skipped(result.skipReason());
        }
        String summary = ("빈 유사 연결 %d개 채움, 피드 %d개, 새 후보 %d명, "
                + "대표곡 확인 %d명 중 %d명(국내 %d명)에서 %d곡, 제외 %d명, 유사 연결 %d명")
                .formatted(result.linksFilled(), result.feedsRead(), result.candidatesAdded(),
                        result.artistsChecked(), result.artistsFound(), result.domesticFound(), result.tracks(),
                        result.rejected(), result.similarChecked());
        if (result.full()) {
            summary += " · 모은 아티스트가 상한에 이르러 후보와 대표곡은 건너뜀";
        }
        if (result.timeLimited()) {
            summary += " · 시간 상한으로 다음 실행에 넘김(" + Stream.of(left("피드", result.feedsLeft(), "개"),
                            left("대표곡", result.artistsLeft(), "명"), left("유사 연결", result.similarLeft(), "명"))
                    .filter(text -> !text.isEmpty())
                    .collect(Collectors.joining(", ")) + ")";
        }
        return JobOutcome.of(status(result.interrupted()), interrupted(summary, result.interrupted()),
                map("linksFilled", result.linksFilled(), "feedsRead", result.feedsRead(),
                        "candidatesAdded", result.candidatesAdded(), "artistsChecked", result.artistsChecked(),
                        "artistsFound", result.artistsFound(), "domesticFound", result.domesticFound(),
                        "tracks", result.tracks(), "rejected", result.rejected(),
                        "similarChecked", result.similarChecked(), "feedsLeft", result.feedsLeft(),
                        "artistsLeft", result.artistsLeft(), "similarLeft", result.similarLeft(),
                        "full", result.full(), "timeLimited", result.timeLimited()));
    }

    private static String left(String name, int count, String unit) {
        return count == 0 ? "" : "%s %d%s".formatted(name, count, unit);
    }

    // 상세 일부를 다음 실행으로 넘기는 것은 상한에 따른 정상 동작이라 성공
    public static JobOutcome concerts(ConcertSyncService.SyncResult result) {
        if (result.skipReason() != null) {
            return JobOutcome.skipped(result.skipReason());
        }
        String summary = "목록 %s, 신규 %d건, 변경 %d건, 상세 %d건, 상세 없음 %d건, 시설 %d건".formatted(
                result.listed() ? "성공" : "중단", result.created(), result.changed(), result.detailed(),
                result.missing(), result.venues());
        return JobOutcome.of(result.listed() ? JobRunStatus.SUCCEEDED : JobRunStatus.FAILED, summary,
                map("listed", result.listed(), "created", result.created(), "changed", result.changed(),
                        "detailed", result.detailed(), "missing", result.missing(), "venues", result.venues()));
    }

    // 못 만든 회원은 탭을 열 때 만들어지므로 일부 실패는 PARTIAL, 대상 모두 실패하면 FAILED.
    // 상한에 걸린 것은 정상 동작이라 성공
    public static JobOutcome weeklyDig(WeeklyDigService.BatchResult result) {
        String summary = "대상 %d명, 묶음 %d개 생성, 후보 부족 %d명, 실패 %d명, 지난 묶음 %d개 삭제".formatted(
                result.users(), result.created(), result.skipped(), result.failed(), result.purged());
        if (result.capped()) {
            summary += " · 상한에 걸려 남은 회원은 탭을 열 때 생성";
        }
        JobRunStatus status = result.failed() == 0 ? JobRunStatus.SUCCEEDED
                : result.failed() == result.users() ? JobRunStatus.FAILED
                : JobRunStatus.PARTIAL;
        return JobOutcome.of(status, summary,
                map("users", result.users(), "created", result.created(), "existing", result.existing(),
                        "skipped", result.skipped(), "failed", result.failed(), "purged", result.purged(),
                        "capped", result.capped()));
    }

    // 한 트랜잭션이라 중간 실패는 예외로 FAILED가 되고 이전 이웃 목록이 그대로 남음
    public static JobOutcome tasteNeighbors(TasteNeighborSyncService.SyncResult result) {
        String summary = "점수가 있는 사용자 %d명, 이웃 %d쌍".formatted(result.users(), result.pairs());
        return JobOutcome.of(JobRunStatus.SUCCEEDED, summary, map("users", result.users(), "pairs", result.pairs()));
    }

    // 양쪽을 모두 평가한 사람이 있어 묶지 않은 곡은 사람이 정할 일이라 건수만 남기고 성공
    public static JobOutcome songVersions(SongVersionService.LinkResult result) {
        String summary = "곡 %d개 확인, %d곡을 같은 곡과 묶음".formatted(result.checked(), result.linked());
        if (result.conflicts() > 0) {
            summary += " · 한 사람이 양쪽에 평가해 묶지 않은 곡 %d개".formatted(result.conflicts());
        }
        return JobOutcome.of(JobRunStatus.SUCCEEDED, summary,
                map("checked", result.checked(), "linked", result.linked(), "conflicts", result.conflicts()));
    }

    // 지우지 못한 사진은 다음 실행에서 다시 대상이 되므로 PARTIAL
    public static JobOutcome avatarOrphans(AvatarOrphanCleanupService.Result result) {
        String summary = "사진 %d개 확인, 쓰이지 않는 사진 %d개 삭제".formatted(result.scanned(), result.deleted());
        if (result.failed() > 0) {
            summary += " · %d개는 지우지 못해 다음 실행에".formatted(result.failed());
        }
        return JobOutcome.of(result.failed() > 0 ? JobRunStatus.PARTIAL : JobRunStatus.SUCCEEDED, summary,
                map("scanned", result.scanned(), "orphaned", result.orphaned(), "deleted", result.deleted(),
                        "failed", result.failed()));
    }

    public static JobOutcome cleanup(String summary, Map<String, Object> result) {
        return JobOutcome.of(JobRunStatus.SUCCEEDED, summary, result);
    }

    private static JobRunStatus status(boolean interrupted) {
        return interrupted ? JobRunStatus.PARTIAL : JobRunStatus.SUCCEEDED;
    }

    private static String interrupted(String summary, boolean interrupted) {
        return interrupted ? summary + LEFT_BY_LOOKUP_FAILURE : summary;
    }

    private static Map<String, Object> map(Object... pairs) {
        Map<String, Object> result = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            result.put((String) pairs[i], pairs[i + 1]);
        }
        return result;
    }
}
