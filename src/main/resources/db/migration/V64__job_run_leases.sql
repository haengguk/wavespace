-- 배포 중 두 버전이 함께 떠 있어도 같은 작업이 한 번만 돌도록 실행 기록을 잠금으로 사용.
-- runner는 실행한 서버(커밋과 무작위 값), lease_expires_at은 실행하는 동안 계속 늘리는 만료 시각,
-- scheduled_for는 울린 예약 시각(수동 실행은 NULL). 이전 버전이 남긴 행은 셋 다 NULL
ALTER TABLE job_runs ADD COLUMN runner VARCHAR(64);
ALTER TABLE job_runs ADD COLUMN lease_expires_at TIMESTAMP(6);
ALTER TABLE job_runs ADD COLUMN scheduled_for TIMESTAMP(6);

-- 한 작업에 실행 중 기록이 둘 이상이면 아래 인덱스를 만들 수 없어 마지막 하나만 남김
UPDATE job_runs SET status = 'FAILED', finished_at = now() AT TIME ZONE 'Asia/Seoul', summary = '서버 재시작으로 중단'
WHERE status = 'RUNNING'
  AND EXISTS (SELECT 1 FROM job_runs newer
              WHERE newer.job = job_runs.job AND newer.status = 'RUNNING' AND newer.id > job_runs.id);

CREATE UNIQUE INDEX uk_job_runs_running ON job_runs (job) WHERE status = 'RUNNING';
-- 금방 끝난 작업을 다른 서버가 같은 예약으로 다시 시작하는 것 방지
CREATE UNIQUE INDEX uk_job_runs_scheduled_for ON job_runs (job, scheduled_for) WHERE scheduled_for IS NOT NULL;
