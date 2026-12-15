-- 주간 디깅 퍼널의 "열어 봄" 단계. 이번 주 탭이 묶음을 처음 불러온 시각이고 이 마이그레이션 전 묶음은 비어 있음
ALTER TABLE weekly_digs ADD COLUMN first_opened_at TIMESTAMP(6);

-- 홈 머리가 미리 만든 묶음(HOME)을 탭 열기(OPEN)와 나눠 셈. 이전 홈 준비 묶음은 OPEN으로 남음
ALTER TABLE weekly_digs DROP CONSTRAINT ck_weekly_digs_created_by;
ALTER TABLE weekly_digs ADD CONSTRAINT ck_weekly_digs_created_by CHECK (created_by IN ('BATCH', 'OPEN', 'HOME'));
