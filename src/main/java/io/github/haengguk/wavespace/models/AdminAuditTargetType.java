package io.github.haengguk.wavespace.models;

public enum AdminAuditTargetType {
    USER,
    REVIEW,
    POST,
    POST_COMMENT,
    LIST,
    LIST_COMMENT,
    REVIEW_COMMENT,
    JOB_RUN,
    ARTIST;

    public static AdminAuditTargetType of(ReportTargetType type) {
        return switch (type) {
            case REVIEW -> REVIEW;
            case POST -> POST;
            case POST_COMMENT -> POST_COMMENT;
            case LIST -> LIST;
            case LIST_COMMENT -> LIST_COMMENT;
            case REVIEW_COMMENT -> REVIEW_COMMENT;
        };
    }

    // 신고 대상이 될 수 있는 콘텐츠가 아니면 null
    public ReportTargetType reportTargetType() {
        return switch (this) {
            case REVIEW -> ReportTargetType.REVIEW;
            case POST -> ReportTargetType.POST;
            case POST_COMMENT -> ReportTargetType.POST_COMMENT;
            case LIST -> ReportTargetType.LIST;
            case LIST_COMMENT -> ReportTargetType.LIST_COMMENT;
            case REVIEW_COMMENT -> ReportTargetType.REVIEW_COMMENT;
            case USER, JOB_RUN, ARTIST -> null;
        };
    }
}
