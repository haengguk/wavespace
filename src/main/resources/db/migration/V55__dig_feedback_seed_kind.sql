-- 추천 근거가 된 시드의 종류. 담기에서 출발한 카드와 평가에서 출발한 카드의 담음률 비교용.
-- 이전 기록은 구분할 수 없어 NULL로 유지
ALTER TABLE dig_feedback ADD COLUMN seed_kind VARCHAR(16);
ALTER TABLE dig_feedback ADD CONSTRAINT ck_dig_feedback_seed_kind CHECK (seed_kind IS NULL OR seed_kind IN (
    'RATING', 'PICK', 'LISTEN_LATER', 'DIG_SAVE', 'SEED'));
