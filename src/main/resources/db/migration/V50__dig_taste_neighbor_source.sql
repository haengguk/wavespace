-- 디깅 판단의 출처에 취향 이웃 허용. V47 목록(쓰지 않는 CONCERT_ARTIST 포함)에 하나를 더함
ALTER TABLE dig_feedback DROP CONSTRAINT ck_dig_feedback_source;
ALTER TABLE dig_feedback ADD CONSTRAINT ck_dig_feedback_source CHECK (source IS NULL OR source IN (
    'SIMILAR_ARTIST', 'KNOWN_ARTIST', 'FRIEND_RATING', 'LIST_NEIGHBOR', 'GENRE_TOP', 'CONCERT_ARTIST',
    'GENRE_CHART', 'GENRE_CATALOG', 'CHART', 'LABEL_MATE', 'FAN_RATING', 'TASTE_NEIGHBOR'));
