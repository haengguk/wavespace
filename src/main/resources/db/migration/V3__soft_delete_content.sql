ALTER TABLE reviews ADD COLUMN deleted_at TIMESTAMP(6);
ALTER TABLE posts ADD COLUMN deleted_at TIMESTAMP(6);
ALTER TABLE post_comments ADD COLUMN deleted_at TIMESTAMP(6);

-- 삭제한 리뷰는 남겨 두되, 같은 곡에 다시 쓸 수 있도록 살아 있는 리뷰만 중복을 막는다.
ALTER TABLE reviews DROP CONSTRAINT uk_reviews_user_song;
CREATE UNIQUE INDEX uk_reviews_user_song_active
    ON reviews (user_id, song_id)
    WHERE deleted_at IS NULL;
