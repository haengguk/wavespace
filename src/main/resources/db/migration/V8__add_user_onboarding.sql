ALTER TABLE users ADD COLUMN onboarded_at TIMESTAMP(6);

-- 기존 사용자는 온보딩 대상이 아님
UPDATE users SET onboarded_at = CURRENT_TIMESTAMP WHERE onboarded_at IS NULL;

CREATE TABLE user_preferred_genres (
    user_id BIGINT NOT NULL,
    genre VARCHAR(30) NOT NULL,
    CONSTRAINT pk_user_preferred_genres PRIMARY KEY (user_id, genre),
    CONSTRAINT fk_user_preferred_genres_user FOREIGN KEY (user_id) REFERENCES users (id)
);
