package io.github.haengguk.wavespace.repositories;

import io.github.haengguk.wavespace.models.ReportTargetType;

import java.time.LocalDateTime;

// 신고 묶음의 키. 접수 목록은 at이 첫 신고 시각, 처리 목록은 처리 시각
public record ReportGroupKey(ReportTargetType targetType, Long targetId, LocalDateTime at) {
}
