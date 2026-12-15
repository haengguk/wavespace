-- 외부 API 일별 호출 수. 메모리 계수는 서버를 다시 띄우면 사라져 한도 근접 이력과 일일 예산 이어 세기용으로 남김.
-- 날짜는 서비스 시간대(한국) 기준. blocked는 일일 예산·호출 정지에 걸려 보내지 않은 호출
CREATE TABLE external_api_usage (
    day DATE NOT NULL,
    provider VARCHAR(16) NOT NULL,
    calls INTEGER NOT NULL DEFAULT 0,
    blocked INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT pk_external_api_usage PRIMARY KEY (day, provider),
    CONSTRAINT ck_external_api_usage_provider CHECK (provider IN ('SETLIST_FM')),
    CONSTRAINT ck_external_api_usage_counts CHECK (calls >= 0 AND blocked >= 0)
);
