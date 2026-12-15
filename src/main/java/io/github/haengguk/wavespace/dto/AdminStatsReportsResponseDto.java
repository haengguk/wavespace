package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Count;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Point;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Unit;

import java.time.LocalDateTime;
import java.util.List;

// 신고 탭 요약. pendingTargets·handledTargets·처리 시간·handledWithinDay는 같은 대상의 신고를 묶은 대상 단위,
// received·queue·reasons는 신고 건 단위. 처리 시간은 대상별 첫 신고부터 처리까지
public record AdminStatsReportsResponseDto(
        LocalDateTime generatedAt,
        AdminStatsRangeDto range,
        Unit unit,
        long pendingTargets,
        LocalDateTime oldestPendingAt,
        Count received,
        long handledTargets,
        Long medianHandlingMinutes,
        AdminStatsShareDto handledWithinDay,
        Queue queue,
        List<ReasonSeries> reasons) {

    // 기간 초 대기 + 접수 − 숨김 − 기각 = 기간 끝(지금) 대기
    public record Queue(long start, long received, long hidden, long dismissed, long end) {
    }

    public record ReasonSeries(String reason, List<Point> points) {
    }
}
