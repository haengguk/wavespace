ALTER TABLE posts
    ADD CONSTRAINT ck_posts_category CHECK (category IN ('FREE', 'RECOMMEND'));
