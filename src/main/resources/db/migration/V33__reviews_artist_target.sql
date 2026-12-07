-- 아티스트 직접 평가. 집계는 아티스트 행에 저장하지 않고 읽을 때 셈(매일 사진 동기화가 같은 행을 고쳐 쓰므로 덮어쓰기 방지)
ALTER TABLE reviews ADD COLUMN artist_id BIGINT;
ALTER TABLE reviews ADD CONSTRAINT fk_reviews_artist FOREIGN KEY (artist_id) REFERENCES artists (id);

-- 곡·앨범·아티스트 중 정확히 하나만 가리킴
ALTER TABLE reviews DROP CONSTRAINT ck_reviews_target;
ALTER TABLE reviews ADD CONSTRAINT ck_reviews_target CHECK (num_nonnulls(song_id, album_id, artist_id) = 1);

-- 동시에 들어온 중복 작성의 최종 방어
CREATE UNIQUE INDEX uk_reviews_user_artist_active ON reviews (user_id, artist_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_reviews_artist_id ON reviews (artist_id);
