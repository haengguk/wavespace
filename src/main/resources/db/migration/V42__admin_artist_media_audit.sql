-- 관리자의 아티스트 사진·배경 수동 지정과 해제 감사 기록 허용
ALTER TABLE admin_audit_logs DROP CONSTRAINT ck_admin_audit_logs_action;
ALTER TABLE admin_audit_logs ADD CONSTRAINT ck_admin_audit_logs_action CHECK (action IN (
    'REPORT_HIDE', 'REPORT_DISMISS', 'USER_SUSPEND', 'USER_SUSPENSION_LIFT',
    'USER_SESSIONS_REVOKE', 'USER_AVATAR_REMOVE', 'JOB_RUN', 'ARTIST_MEDIA_SET', 'ARTIST_MEDIA_RELEASE'));

ALTER TABLE admin_audit_logs DROP CONSTRAINT ck_admin_audit_logs_target_type;
ALTER TABLE admin_audit_logs ADD CONSTRAINT ck_admin_audit_logs_target_type CHECK (target_type IN (
    'USER', 'REVIEW', 'POST', 'POST_COMMENT', 'LIST', 'LIST_COMMENT', 'REVIEW_COMMENT', 'JOB_RUN', 'ARTIST'));
