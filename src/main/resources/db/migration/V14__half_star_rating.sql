-- 컬럼 의미가 바뀌므로 이름도 변경. 놓친 코드가 조용히 두 배 값을 읽지 않고 쿼리 오류로 드러남
ALTER TABLE reviews RENAME COLUMN rating TO rating_half;

-- 1~5점을 반 단위 정수(2~10)로 변환. songs.average_rating은 5점 척도 그대로라 재계산 불필요
UPDATE reviews SET rating_half = rating_half * 2;

-- 범위 밖 값이 있으면 조용히 고치지 않고 마이그레이션 실패
ALTER TABLE reviews ADD CONSTRAINT ck_reviews_rating_half CHECK (rating_half BETWEEN 1 AND 10);
