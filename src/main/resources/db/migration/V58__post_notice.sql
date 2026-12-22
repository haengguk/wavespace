-- 커뮤니티 맨 위에 두는 공지. 최근에 올린 공지부터 놓기 위한 시각이고, 공지가 아닌 글은 NULL
ALTER TABLE posts ADD COLUMN notice_at TIMESTAMP(6);

CREATE INDEX idx_posts_notice_live ON posts (notice_at DESC, id DESC)
    WHERE notice_at IS NOT NULL AND deleted_at IS NULL;
