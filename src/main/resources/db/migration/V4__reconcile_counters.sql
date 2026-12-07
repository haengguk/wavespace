-- 락 없이 갱신되던 기간에 어긋났을 수 있는 카운터를 원본 행 기준으로 한 번 맞춘다.
UPDATE songs s
SET like_count = (SELECT COUNT(*) FROM song_likes l WHERE l.song_id = s.id),
    review_count = (SELECT COUNT(*) FROM reviews r WHERE r.song_id = s.id AND r.deleted_at IS NULL),
    average_rating = COALESCE((
        SELECT ROUND(AVG(r.rating)::numeric, 1)
        FROM reviews r
        WHERE r.song_id = s.id AND r.deleted_at IS NULL
    ), 0);

UPDATE reviews r
SET like_count = (SELECT COUNT(*) FROM review_likes l WHERE l.review_id = r.id);

UPDATE posts p
SET like_count = (SELECT COUNT(*) FROM post_likes l WHERE l.post_id = p.id),
    comment_count = (SELECT COUNT(*) FROM post_comments c WHERE c.post_id = p.id AND c.deleted_at IS NULL);

UPDATE post_comments c
SET like_count = (SELECT COUNT(*) FROM post_comment_likes l WHERE l.comment_id = c.id);
