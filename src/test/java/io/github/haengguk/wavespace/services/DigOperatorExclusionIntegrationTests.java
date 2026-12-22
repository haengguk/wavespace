package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.support.DigFixture;
import io.github.haengguk.wavespace.support.DigFixture.TestArtist;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

// 운영자의 평가와 리스트는 사람을 근거로 드는 디깅 추천의 재료로 쓰지 않음
class DigOperatorExclusionIntegrationTests extends DigCardsTestBase {

    private static final int HIGH_RATING_HALF = 9;

    @Test
    void 운영자의_평가와_리스트에서는_곡을_가져오지_않는다() {
        long me = fixture.user("dig-viewer");
        long other = fixture.user("dig-other");
        TestArtist seed = fixture.artist("Operator Seed", DigFixture.UNNAMED_GENRE);
        TestArtist pick = fixture.artist("Operator Pick", DigFixture.UNNAMED_GENRE);
        fixture.rate(me, seed.songId(), 10, 1);
        fixture.rate(other, seed.songId(), 10, 1);
        fixture.rate(other, pick.songId(), 10, 1);
        jdbc.update("""
                INSERT INTO taste_neighbors (user_id, neighbor_id, overlap_count, gap_half, match_percent, rank_score,
                                             calculated_at)
                VALUES (?, ?, 8, 0.00, 100, 99.00, LOCALTIMESTAMP)
                """, me, other);
        list(other, seed.songId(), pick.songId());

        assertThat(sourcesWith(me, seed, pick)).containsExactly(true, true, true);
        jdbc.update("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, LOCALTIMESTAMP)", me, other);
        assertThat(friendRated(me, pick)).isTrue();

        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", other);

        assertThat(friendRated(me, pick)).isFalse();
        jdbc.update("DELETE FROM follows WHERE follower_id = ?", me);
        assertThat(sourcesWith(me, seed, pick)).containsExactly(false, false, false);
    }

    // 같은 아티스트를 좋아한 사람, 취향 이웃, 남의 리스트 순
    private List<Boolean> sourcesWith(long me, TestArtist seed, TestArtist pick) {
        LocalDateTime skipSince = LocalDateTime.now(clock).minusDays(30);
        return List.of(
                repository.findFanRatings(me, seed.itunesId(), HIGH_RATING_HALF, null, skipSince, 50).stream()
                        .anyMatch(row -> row.song().songId().equals(pick.songId())),
                repository.findNeighborRatings(me, 70, 10, HIGH_RATING_HALF, skipSince, 10).stream()
                        .anyMatch(row -> row.song().songId().equals(pick.songId())),
                repository.findListNeighbors(me, HIGH_RATING_HALF, skipSince, 50).stream()
                        .anyMatch(row -> row.song().songId().equals(pick.songId())));
    }

    private boolean friendRated(long me, TestArtist pick) {
        LocalDateTime now = LocalDateTime.now(clock);
        return repository.findFriendRatings(me, HIGH_RATING_HALF, now.minusDays(30), now.minusDays(30), 50).stream()
                .anyMatch(row -> row.song().songId().equals(pick.songId()));
    }

    private void list(long owner, long... songIds) {
        Long listId = jdbc.queryForObject("""
                INSERT INTO lists (user_id, title, item_count, created_at, updated_at)
                VALUES (?, '리스트', ?, LOCALTIMESTAMP, LOCALTIMESTAMP) RETURNING id
                """, Long.class, owner, songIds.length);
        for (int i = 0; i < songIds.length; i++) {
            jdbc.update("INSERT INTO list_items (list_id, song_id, position, created_at) VALUES (?, ?, ?, LOCALTIMESTAMP)",
                    listId, songIds[i], i + 1);
        }
    }
}
