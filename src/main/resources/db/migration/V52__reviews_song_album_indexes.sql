-- 곡·앨범 상세 리뷰 탭의 최신순·인기순 페이지용. 대상별로 정렬된 인덱스가 없어 곡은 리뷰 전체를 훑고
-- 앨범은 그 앨범 리뷰를 모두 읽어 정렬하던 조회를, 대상의 리뷰만 정렬 순서대로 읽고 LIMIT에서 멈추도록.
-- 정렬 끝의 id는 페이지 경계 순서 고정용 보조 키
CREATE INDEX idx_reviews_song_created_live ON reviews (song_id, created_at DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_reviews_song_likes_live ON reviews (song_id, like_count DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_reviews_album_created_live ON reviews (album_id, created_at DESC, id DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_reviews_album_likes_live ON reviews (album_id, like_count DESC, id DESC) WHERE deleted_at IS NULL;
