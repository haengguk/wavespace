-- 신고 없이 관리자가 바로 숨긴 콘텐츠의 감사 기록 허용
ALTER TABLE admin_audit_logs DROP CONSTRAINT ck_admin_audit_logs_action;
ALTER TABLE admin_audit_logs ADD CONSTRAINT ck_admin_audit_logs_action CHECK (action IN (
    'REPORT_HIDE', 'REPORT_DISMISS', 'CONTENT_HIDE', 'USER_SUSPEND', 'USER_SUSPENSION_LIFT',
    'USER_SESSIONS_REVOKE', 'USER_AVATAR_REMOVE', 'JOB_RUN', 'ARTIST_MEDIA_SET', 'ARTIST_MEDIA_RELEASE'));
