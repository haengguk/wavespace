-- 리뷰 제목. 선택 입력이라 기존 리뷰는 제목 없이 유지
ALTER TABLE reviews ADD COLUMN headline VARCHAR(100);
