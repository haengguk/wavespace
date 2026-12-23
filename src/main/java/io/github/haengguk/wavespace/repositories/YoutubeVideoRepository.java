package io.github.haengguk.wavespace.repositories;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public class YoutubeVideoRepository {

    // videoId가 null이면 검색했지만 영상이 없던 곡
    public record StoredVideo(String videoId, LocalDateTime searchedAt) {
    }

    private final NamedParameterJdbcTemplate jdbc;

    public YoutubeVideoRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<StoredVideo> find(String query) {
        List<StoredVideo> rows = jdbc.query(
                "SELECT video_id, searched_at FROM youtube_videos WHERE query = :query",
                new MapSqlParameterSource("query", query),
                (rs, row) -> new StoredVideo(rs.getString("video_id"),
                        rs.getObject("searched_at", LocalDateTime.class)));
        return rows.stream().findFirst();
    }

    // 같은 곡을 동시에 찾으면 나중 결과로 덮어씀
    public void save(String query, String videoId, LocalDateTime searchedAt) {
        jdbc.update("""
                INSERT INTO youtube_videos (query, video_id, searched_at)
                VALUES (:query, :videoId, :searchedAt)
                ON CONFLICT (query) DO UPDATE
                SET video_id = EXCLUDED.video_id, searched_at = EXCLUDED.searched_at
                """, new MapSqlParameterSource("query", query)
                .addValue("videoId", videoId)
                .addValue("searchedAt", searchedAt));
    }

    public int deleteSearchedBefore(LocalDateTime cutoff) {
        return jdbc.update("DELETE FROM youtube_videos WHERE searched_at < :cutoff",
                new MapSqlParameterSource("cutoff", cutoff));
    }
}
