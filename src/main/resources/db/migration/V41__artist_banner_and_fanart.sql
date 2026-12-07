-- 아티스트 머리말 배경(배너)과 Fanart.tv 사진. 출처별로 따로 저장해 Fanart.tv 키를 비우면 재수집 없이 위키미디어 값만 사용
ALTER TABLE artists
    ADD COLUMN image_source VARCHAR(16),
    ADD COLUMN image_width INTEGER,
    ADD COLUMN image_height INTEGER,
    ADD COLUMN banner_file VARCHAR(512),
    ADD COLUMN banner_author VARCHAR(512),
    ADD COLUMN banner_license VARCHAR(128),
    ADD COLUMN banner_license_url VARCHAR(512),
    ADD COLUMN banner_source VARCHAR(16),
    ADD COLUMN banner_status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    ADD COLUMN banner_focus_y SMALLINT NOT NULL DEFAULT 30,
    ADD COLUMN banner_checked_at TIMESTAMP(6),
    ADD COLUMN fanart_thumb_url VARCHAR(512),
    ADD COLUMN fanart_background_url VARCHAR(512),
    ADD COLUMN fanart_status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    ADD COLUMN fanart_checked_at TIMESTAMP(6);

UPDATE artists
SET image_source = 'WIKIMEDIA'
WHERE image_status = 'FOUND' AND image_file IS NOT NULL;

ALTER TABLE artists
    ADD CONSTRAINT ck_artists_image_source CHECK (image_source IS NULL OR image_source IN ('WIKIMEDIA', 'MANUAL')),
    ADD CONSTRAINT ck_artists_banner_source CHECK (banner_source IS NULL OR banner_source IN ('WIKIMEDIA', 'MANUAL')),
    ADD CONSTRAINT ck_artists_banner_status CHECK (banner_status IN ('PENDING', 'FOUND', 'NONE')),
    ADD CONSTRAINT ck_artists_banner_focus_y CHECK (banner_focus_y BETWEEN 0 AND 100),
    ADD CONSTRAINT ck_artists_fanart_status CHECK (fanart_status IN ('PENDING', 'FOUND', 'NONE'));

CREATE INDEX idx_artists_banner_status_checked ON artists (banner_status, banner_checked_at);
CREATE INDEX idx_artists_fanart_status_checked ON artists (fanart_status, fanart_checked_at);
