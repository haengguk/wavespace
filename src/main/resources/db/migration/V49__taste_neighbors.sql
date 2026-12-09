-- 취향 이웃. 매일 새벽 통째로 다시 계산해 넣음. "내 이웃을 가까운 순으로" 읽기를 단순하게 하려고 쌍마다 두 줄(나 → 상대, 상대 → 나)
-- gap_half는 같이 평가한 아티스트의 별점 차 평균(반 단위), rank_score는 match_percent × 겹침 / (겹침 + 5).
-- 퍼센트와 순위 점수는 계산할 때 정해지는 값이지만, 정렬·필터를 인덱스로 처리하려고 함께 저장
CREATE TABLE taste_neighbors (
    user_id BIGINT NOT NULL,
    neighbor_id BIGINT NOT NULL,
    overlap_count INTEGER NOT NULL,
    gap_half NUMERIC(4, 2) NOT NULL,
    match_percent SMALLINT NOT NULL,
    rank_score NUMERIC(6, 2) NOT NULL,
    calculated_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_taste_neighbors PRIMARY KEY (user_id, neighbor_id),
    -- 탈퇴는 사용자 행을 지우지 않아 연쇄 삭제 대신 탈퇴 처리에서 양쪽 줄을 직접 지움
    CONSTRAINT fk_taste_neighbors_user FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT fk_taste_neighbors_neighbor FOREIGN KEY (neighbor_id) REFERENCES users (id),
    CONSTRAINT ck_taste_neighbors_not_self CHECK (user_id <> neighbor_id),
    CONSTRAINT ck_taste_neighbors_percent CHECK (match_percent BETWEEN 0 AND 100)
);

-- 내 이웃을 가까운 순으로. 같은 점수는 상대 번호 순으로 고정
CREATE INDEX idx_taste_neighbors_rank ON taste_neighbors (user_id, rank_score DESC, neighbor_id);

-- 관리자 작업 실행 기록에 TASTE_NEIGHBOR_SYNC 허용. V48 목록에 하나를 더함
ALTER TABLE job_runs DROP CONSTRAINT ck_job_runs_job;
ALTER TABLE job_runs ADD CONSTRAINT ck_job_runs_job CHECK (job IN (
    'CHART_SYNC', 'CATALOG_REVALIDATE', 'ARTIST_IMAGE_SYNC', 'CONCERT_SYNC', 'RELEASE_SYNC',
    'DIG_POOL_SYNC', 'WEEKLY_DIG', 'TASTE_NEIGHBOR_SYNC', 'REFRESH_TOKEN_CLEANUP', 'EMAIL_TOKEN_CLEANUP',
    'STATS_RETENTION', 'AVATAR_ORPHAN_CLEANUP'));
