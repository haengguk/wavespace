package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Count;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Point;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Unit;

import java.time.LocalDateTime;
import java.util.List;

// 관리자 카탈로그 탭. 상태 수는 지금 시점, 앨범 추가는 기간
public record AdminStatsCatalogResponseDto(
        LocalDateTime generatedAt,
        AdminStatsRangeDto range,
        Unit unit,
        Statuses songs,
        Statuses albums,
        Count albumsAdded,
        List<Point> albumAdditions,
        List<ChartFetch> chartFetches,
        Concerts concerts) {

    // 정상·제공 중단(스토어에서 내려감)·삭제
    public record Statuses(long active, long unavailable, long removed) {
    }

    public record ChartFetch(String country, String chartType, LocalDateTime fetchedAt) {
    }

    // 활성 공연 → 상세 받음 → 아티스트 확정 연결. suggestedOnly는 상세를 받았지만 확신 못 한 후보만 있는 공연
    public record Concerts(long active, long detailed, long linked, long suggestedOnly) {
    }
}
