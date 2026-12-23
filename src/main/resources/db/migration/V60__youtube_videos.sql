-- 곡 화면에 연결할 YouTube 영상의 검색 결과. 검색은 하루 횟수가 정해져 있어 같은 곡을 다시 찾지 않기 위한 보관.
-- API 약관상 30일을 넘겨 보관할 수 없는 값. video_id가 NULL이면 검색했지만 영상이 없던 곡
CREATE TABLE youtube_videos (
    query       VARCHAR(300) NOT NULL,
    video_id    VARCHAR(32),
    searched_at TIMESTAMP(6) NOT NULL,
    CONSTRAINT pk_youtube_videos PRIMARY KEY (query)
);
