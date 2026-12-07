-- 아티스트도 나중에 듣기 대상. 곡·앨범·아티스트 중 정확히 하나
ALTER TABLE listen_later ADD COLUMN artist_id BIGINT;
ALTER TABLE listen_later ADD CONSTRAINT fk_listen_later_artist FOREIGN KEY (artist_id) REFERENCES artists (id);
ALTER TABLE listen_later DROP CONSTRAINT ck_listen_later_target;
ALTER TABLE listen_later ADD CONSTRAINT ck_listen_later_target CHECK (num_nonnulls(song_id, album_id, artist_id) = 1);
CREATE UNIQUE INDEX uk_listen_later_user_artist ON listen_later (user_id, artist_id) WHERE artist_id IS NOT NULL;

-- 리스트 항목도 같은 규칙
ALTER TABLE list_items ADD COLUMN artist_id BIGINT;
ALTER TABLE list_items ADD CONSTRAINT fk_list_items_artist FOREIGN KEY (artist_id) REFERENCES artists (id);
ALTER TABLE list_items DROP CONSTRAINT ck_list_items_target;
ALTER TABLE list_items ADD CONSTRAINT ck_list_items_target CHECK (num_nonnulls(song_id, album_id, artist_id) = 1);
CREATE UNIQUE INDEX uk_list_items_list_artist ON list_items (list_id, artist_id) WHERE artist_id IS NOT NULL;
CREATE INDEX idx_list_items_artist_id ON list_items (artist_id) WHERE artist_id IS NOT NULL;
