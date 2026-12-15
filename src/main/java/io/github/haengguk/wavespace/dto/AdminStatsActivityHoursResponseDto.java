package io.github.haengguk.wavespace.dto;

import java.time.LocalDateTime;
import java.util.List;

// 기간 안 평가·리뷰·글·댓글(삭제 제외)의 요일·시간별 개수. cells[요일][시]: 요일은 월요일 0 ~ 일요일 6, 시는 0~23.
// 생성 시각은 서비스 시간대(Asia/Seoul) 그대로 저장되므로 변환 없이 나눔
public record AdminStatsActivityHoursResponseDto(
        LocalDateTime generatedAt,
        AdminStatsRangeDto range,
        List<List<Long>> cells,
        long total) {
}
