-- 로그인 전용 아이디. 화면·검색에는 쓰지 않음
ALTER TABLE users ADD COLUMN login_id VARCHAR(255);
ALTER TABLE users ADD COLUMN username_changed_at TIMESTAMP(6);

-- 비밀번호로 로그인할 수 있는 계정만 지금 아이디를 로그인 아이디로 복사. 소셜 전용·탈퇴 계정은 NULL
UPDATE users SET login_id = username WHERE password IS NOT NULL AND deleted_at IS NULL;

-- 대소문자만 다른 아이디·이름 금지. NULL은 여러 개 허용
CREATE UNIQUE INDEX uk_users_login_id_lower ON users (lower(login_id));
CREATE UNIQUE INDEX uk_users_username_lower ON users (lower(username));
