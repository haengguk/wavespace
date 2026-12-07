ALTER TABLE reviews
    ADD CONSTRAINT uk_reviews_user_song UNIQUE (user_id, song_id);
