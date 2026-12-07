-- 회원 이름 앞부분 일치 검색용. lower()의 결과가 text라 text_pattern_ops, 정렬 규칙과 무관하게 LIKE 'q%'가 인덱스를 탐
-- 탈퇴 회원은 검색 대상이 아니라 부분 인덱스
CREATE INDEX idx_users_username_lower ON users (lower(username) text_pattern_ops) WHERE deleted_at IS NULL;
