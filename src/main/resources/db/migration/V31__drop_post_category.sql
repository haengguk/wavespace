-- 게시글 분류 기능 제거(b50ed14) 후 읽는 곳 없이 남은 열과 제약 정리. 추천의 뜻은 곡 첨부가 대신함
ALTER TABLE posts DROP CONSTRAINT ck_posts_category;
ALTER TABLE posts DROP COLUMN category;
