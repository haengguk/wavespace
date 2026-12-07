-- R2 객체 키. 공개 주소는 프론트가 기준 주소를 붙여 만듦
ALTER TABLE users ADD COLUMN avatar_key VARCHAR(100);
