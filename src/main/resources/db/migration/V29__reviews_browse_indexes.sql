-- 리뷰 둘러보기의 인기순·이번 주와 최신순 첫 페이지용. 정렬 순서 그대로 읽어 LIMIT에서 바로 멈추기 위한 인덱스.
-- 본문 조건까지 넣으면 ORM이 만든 trim 식과 맞지 않을 수 있어 삭제 조건만 부분 인덱스로
CREATE INDEX idx_reviews_popular_live ON reviews (like_count DESC, comment_count DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_reviews_created_at_live ON reviews (created_at DESC, id DESC) WHERE deleted_at IS NULL;
