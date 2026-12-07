ALTER TABLE lists ADD COLUMN is_private BOOLEAN NOT NULL DEFAULT FALSE;
-- 고정한 순서대로 프로필 맨 앞에 놓기 위한 시각. 고정하지 않은 리스트는 NULL
ALTER TABLE lists ADD COLUMN pinned_at TIMESTAMP(6);

-- 프로필 목록의 고정 우선 정렬과 고정 개수 확인용
CREATE INDEX idx_lists_owner_pinned ON lists (user_id, pinned_at DESC NULLS LAST, updated_at DESC, id DESC)
    WHERE deleted_at IS NULL;
