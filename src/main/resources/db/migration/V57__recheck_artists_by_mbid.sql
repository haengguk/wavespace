-- MBID로 위키데이터 항목을 찾는 조회가 생겨, MBID만 있고 항목을 찾지 못한 아티스트를 다음 수집에서 한 번 더 확인.
-- 사진·배경·정보는 한 번에 조회하므로 정보만 대기로 돌림
UPDATE artists SET info_status = 'PENDING', info_checked_at = NULL
WHERE musicbrainz_id IS NOT NULL AND wikidata_id IS NULL AND info_status = 'NONE';
