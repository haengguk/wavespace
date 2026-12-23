-- 후보 출처에 직접 고른 명단(PICKED)과 비슷한 아티스트 목록에 이름만 있던 팀(SIMILAR) 허용. V56 목록에 둘을 더함
ALTER TABLE artist_candidates DROP CONSTRAINT ck_artist_candidates_origin;
ALTER TABLE artist_candidates ADD CONSTRAINT ck_artist_candidates_origin CHECK (origin IN (
    'GENRE_FEED', 'WIKIDATA', 'PICKED', 'SIMILAR'));
