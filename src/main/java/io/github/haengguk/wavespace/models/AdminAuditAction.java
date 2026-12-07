package io.github.haengguk.wavespace.models;

public enum AdminAuditAction {
    REPORT_HIDE,
    REPORT_DISMISS,
    USER_SUSPEND,
    USER_SUSPENSION_LIFT,
    USER_SESSIONS_REVOKE,
    USER_AVATAR_REMOVE,
    JOB_RUN,
    // 아티스트 사진·배경 수동 지정과 해제. 어느 쪽인지는 details.kind
    ARTIST_MEDIA_SET,
    ARTIST_MEDIA_RELEASE;

    public static AdminAuditAction of(ReportAction action) {
        return switch (action) {
            case HIDE -> REPORT_HIDE;
            case DISMISS -> REPORT_DISMISS;
        };
    }
}
