package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Count;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Point;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Unit;
import io.github.haengguk.wavespace.models.AdminAuditAction;

import java.time.LocalDateTime;
import java.util.List;

// 관리 기록 요약. actions는 조치 종류마다 하나(enum 순서), 기간 안에 없던 조치도 0으로 채움
public record AdminStatsAuditResponseDto(
        LocalDateTime generatedAt,
        AdminStatsRangeDto range,
        Unit unit,
        Count total,
        Count suspensions,
        Count sessionRevokes,
        List<ActionSeries> actions) {

    public record ActionSeries(AdminAuditAction action, List<Point> points) {
    }
}
