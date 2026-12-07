package io.github.haengguk.wavespace.dto;

import java.util.List;

// sort는 적용된 정렬 코드. minRatings와 priorWeight는 화면 도움말용 설정값(평가 수 정렬의 최소 평가 수는 1),
// globalAverage는 정렬·필터와 무관한 같은 종류 전체 평균
public record RankingResponseDto(
        List<RankingItemResponseDto> items,
        String sort,
        int minRatings,
        int priorWeight,
        double globalAverage) {
}
