-- iTunes releaseDate의 날짜 부분(Apple 스토어 표기와 같음). 기존 행은 연도만 알아 null, 채우기 배치가 lookup으로 보충
ALTER TABLE albums ADD COLUMN release_date DATE;

-- 발매 형태. iTunes 앨범 이름 끝(' - Single', ' - EP')으로 구분하고 모르면 null
ALTER TABLE albums ADD COLUMN record_type VARCHAR(8);
ALTER TABLE albums ADD CONSTRAINT ck_albums_record_type CHECK (record_type IN ('ALBUM', 'EP', 'SINGLE'));

-- 기존 행은 저장된 제목이 iTunes 앨범 이름 그대로라 바로 판정
UPDATE albums
SET record_type = CASE
        WHEN title LIKE '% - Single' THEN 'SINGLE'
        WHEN title LIKE '% - EP' THEN 'EP'
        ELSE 'ALBUM'
    END;

-- 최근 발매 목록(신보) 조회용
CREATE INDEX idx_albums_release_date ON albums (release_date DESC) WHERE release_date IS NOT NULL;

-- 아티스트별 신보 확인 순회 시각
ALTER TABLE artists ADD COLUMN releases_checked_at TIMESTAMP(6);
