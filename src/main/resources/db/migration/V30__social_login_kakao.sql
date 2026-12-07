-- 카카오 로그인 추가. 기존 연결 행은 그대로 두고 허용 제공자 목록만 교체
ALTER TABLE user_identities DROP CONSTRAINT ck_user_identities_provider;
ALTER TABLE user_identities
    ADD CONSTRAINT ck_user_identities_provider CHECK (provider IN ('GOOGLE', 'NAVER', 'KAKAO'));
