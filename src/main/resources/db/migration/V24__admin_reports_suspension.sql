-- 관리자 역할과 이용 정지. 무기한 정지는 suspended_until = '9999-12-31'
ALTER TABLE users ADD COLUMN role VARCHAR(16) NOT NULL DEFAULT 'USER';
ALTER TABLE users ADD CONSTRAINT ck_users_role CHECK (role IN ('USER', 'ADMIN'));
ALTER TABLE users ADD COLUMN suspended_until TIMESTAMP(6);
ALTER TABLE users ADD COLUMN suspension_reason VARCHAR(500);

-- 신고 처리 기록. 한 번의 처리로 같은 대상의 접수 신고가 같은 handled_at을 가짐
ALTER TABLE reports ADD COLUMN handled_by BIGINT;
ALTER TABLE reports ADD CONSTRAINT fk_reports_handled_by FOREIGN KEY (handled_by) REFERENCES users (id);
ALTER TABLE reports ADD COLUMN handled_at TIMESTAMP(6);
ALTER TABLE reports ADD COLUMN admin_note VARCHAR(500);
ALTER TABLE reports ADD COLUMN action VARCHAR(16);
ALTER TABLE reports ADD CONSTRAINT ck_reports_action CHECK (action IS NULL OR action IN ('HIDE', 'DISMISS'));

-- 처리됨 목록의 처리 시각 역순 조회
CREATE INDEX idx_reports_handled_at ON reports (handled_at) WHERE handled_at IS NOT NULL;
