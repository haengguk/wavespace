package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.ReportTargetType;
import io.github.haengguk.wavespace.models.User;

// 신고 대상의 관리용 요약. 행이 아예 없으면 author가 null이고 deleted
public record ReportTarget(
        ReportTargetType type,
        Long id,
        String preview,
        String title,
        String path,
        boolean deleted,
        User author) {

    static ReportTarget missing(ReportTargetType type, Long id) {
        return new ReportTarget(type, id, null, null, null, true, null);
    }
}
