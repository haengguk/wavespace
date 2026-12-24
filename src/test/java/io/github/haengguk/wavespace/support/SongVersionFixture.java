package io.github.haengguk.wavespace.support;

import io.github.haengguk.wavespace.models.Song;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.stream.LongStream;
import java.util.stream.Stream;

// 이미 저장된 곡들을 같은 곡의 판으로 묶고, 서비스가 하듯 합친 평가 수와 평균을 모든 판에 저장
public final class SongVersionFixture {

    private SongVersionFixture() {
    }

    public static void group(JdbcTemplate jdbc, Song base, Song... others) {
        group(jdbc, base.getId(), Stream.of(others).mapToLong(Song::getId).toArray());
    }

    public static void group(JdbcTemplate jdbc, long baseId, long... otherIds) {
        LongStream.concat(LongStream.of(baseId), LongStream.of(otherIds))
                .forEach(id -> jdbc.update("UPDATE songs SET version_group_id = ? WHERE id = ?", baseId, id));
        jdbc.update("""
                UPDATE songs SET review_count = stats.n, average_rating = stats.average
                FROM (SELECT COUNT(*) AS n, COALESCE(ROUND(AVG(review.rating_half) / 2.0, 1), 0) AS average
                      FROM reviews review JOIN songs rated ON rated.id = review.song_id
                      WHERE rated.version_group_id = ? AND review.deleted_at IS NULL) stats
                WHERE songs.version_group_id = ?
                """, baseId, baseId);
    }
}
