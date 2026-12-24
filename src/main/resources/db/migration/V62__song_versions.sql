-- Apple이 번호를 여러 개 준 같은 곡(나라별 등록, 싱글과 앨범)의 묶음. 값은 기준 곡의 번호이고 기준 곡도 같은 값, 혼자인 곡은 NULL.
-- review_count와 average_rating에는 묶음 전체의 값을 모든 판에 저장
ALTER TABLE songs ADD COLUMN version_group_id BIGINT;
ALTER TABLE songs ADD CONSTRAINT fk_songs_version_group FOREIGN KEY (version_group_id) REFERENCES songs (id);
CREATE INDEX idx_songs_version_group ON songs (version_group_id) WHERE version_group_id IS NOT NULL;

-- 관리자 작업 실행 기록에 SONG_VERSION_LINK 허용. V56 목록에 하나를 더함
ALTER TABLE job_runs DROP CONSTRAINT ck_job_runs_job;
ALTER TABLE job_runs ADD CONSTRAINT ck_job_runs_job CHECK (job IN (
    'CHART_SYNC', 'CATALOG_REVALIDATE', 'ARTIST_IMAGE_SYNC', 'CONCERT_SYNC', 'RELEASE_SYNC',
    'DIG_POOL_SYNC', 'CATALOG_EXPAND', 'WEEKLY_DIG', 'TASTE_NEIGHBOR_SYNC', 'SONG_VERSION_LINK',
    'REFRESH_TOKEN_CLEANUP', 'EMAIL_TOKEN_CLEANUP', 'STATS_RETENTION', 'AVATAR_ORPHAN_CLEANUP'));
