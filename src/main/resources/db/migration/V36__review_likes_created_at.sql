-- 리뷰 좋아요를 누른 시각. 기존 행은 시각을 모르므로 null 허용(집계에서 제외)
ALTER TABLE review_likes ADD COLUMN created_at TIMESTAMP(6);

-- 살아 있는 좋아요는 같은 사람·같은 리뷰의 좋아요 알림 시각으로 복원.
-- 알림은 쌍마다 하나뿐이라 취소 후 다시 누른 좋아요는 첫 시각으로, 알림이 없는 자기 리뷰 좋아요는 null로 남음
UPDATE review_likes rl
SET created_at = n.liked_at
FROM (SELECT actor_id, target_id, max(created_at) AS liked_at
      FROM notifications
      WHERE type = 'REVIEW_LIKE'
      GROUP BY actor_id, target_id) n
WHERE n.actor_id = rl.user_id
  AND n.target_id = rl.review_id;

-- 최근 반응 창(요즘 뜨는 리뷰) 조회용
CREATE INDEX idx_review_likes_created_at ON review_likes (created_at) WHERE created_at IS NOT NULL;
CREATE INDEX idx_review_comments_created_at_live ON review_comments (created_at) WHERE deleted_at IS NULL;
