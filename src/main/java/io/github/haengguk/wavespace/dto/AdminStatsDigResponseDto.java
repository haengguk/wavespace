package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.dto.AdminStatsOverviewResponseDto.Count;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Point;
import io.github.haengguk.wavespace.dto.AdminStatsTrendsResponseDto.Unit;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// 디깅 탭. 판단(judgements·saveShare·actions·sources)은 판단 기록의 마지막 판단 시각이 기간 안인 것,
// 묶음(funnel·createdBy)은 기간이 걸친 주(fromWeek~toWeek)의 묶음 단위
public record AdminStatsDigResponseDto(
        LocalDateTime generatedAt,
        AdminStatsRangeDto range,
        Unit unit,
        Week week,
        Count judgements,
        AdminStatsShareDto saveShare,
        long neighborPairs,
        Funnel funnel,
        Actions actions,
        List<SourceShare> sources,
        CreatedBy createdBy) {

    // 이번 주 묶음 곡 중 판단이 끝난 곡. 리뷰를 남긴 곡도 판단으로 셈(사용자 화면의 곡 상태와 같은 기준)
    public record Week(LocalDate weekStart, long digs, long items, long judgedItems) {
    }

    // 앞 단계를 모두 지난 묶음만 셈. 열어 봄은 처음 연 시각이 있거나 판단이 있는 묶음(열람 기록 전 묶음 포함)
    public record Funnel(LocalDate fromWeek, LocalDate toWeek, long received, long opened, long judged, long saved,
            long rated) {
    }

    public record Actions(List<Point> save, List<Point> skip, List<Point> rate) {
    }

    // 많이 판단한 줄부터. 출처가 없는 판단은 빠짐.
    // 비슷한 아티스트·같은 레이블·같은 장르는 시드 종류별로 나뉘어 여러 줄이고, 다른 출처는 seedGroup이 null.
    // users는 그 줄을 판단한 사람 수. 줄끼리 같은 사람이 겹쳐 더할 수 없음
    public record SourceShare(String source, SeedGroup seedGroup, long total, long saved, long users) {
    }

    public enum SeedGroup {
        // 디깅에서 담은 아티스트
        SAVED,
        // 높은 평가·최애·나중에 듣기
        RATED,
        // 아티스트 화면에서 시작한 디깅과 종류를 남기기 전 기록. 앞의 둘과 비교하지 않음
        ETC
    }

    public record CreatedBy(long batch, long open, long home) {
    }
}
