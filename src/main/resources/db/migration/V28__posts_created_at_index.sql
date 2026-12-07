-- 커뮤니티 최신순 목록과 '요즘 이야기되는 곡'의 최근 30일 집계용. 삭제된 글은 두 조회 모두 제외라 부분 인덱스
CREATE INDEX idx_posts_created_at_live ON posts (created_at) WHERE deleted_at IS NULL;
