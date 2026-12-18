package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.ResourceAccessException;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 장르 피드와 iTunes 조회는 가짜로 두고 피드 합치기, 곡 저장, 실패 때 기존 목록 유지를 확인
@PostgreSqlIntegrationTest
class GenreTopSyncIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 900);
    private static final int J_POP = 27;
    private static final int JAZZ = 11;
    private static final int CLASSICAL = 5;
    private static final int ROCK = 21;
    private static final int KOREAN_ROCK = 1249;

    @MockitoBean
    private AppleGenreFeedClient feedClient;
    @MockitoBean
    private ItunesClient itunesClient;

    @Autowired
    private GenreTopSyncService syncService;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private NamedParameterJdbcTemplate namedJdbc;

    private final Map<Integer, List<Long>> feeds = new HashMap<>();
    private final Map<Long, ItunesResultDto> store = new HashMap<>();
    private final List<Long> trackIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        reset(feedClient, itunesClient);
        jdbc.update("DELETE FROM genre_top_tracks");
        stubFeeds();
        when(itunesClient.lookupMany(anyList(), any())).thenAnswer(invocation -> {
            List<Long> ids = invocation.getArgument(0);
            return ids.stream().filter(store::containsKey).map(store::get).toList();
        });
    }

    private void stubFeeds() {
        when(feedClient.fetchTopSongIds(anyInt()))
                .thenAnswer(invocation -> feeds.getOrDefault(invocation.<Integer>getArgument(0), List.of()));
    }

    @AfterEach
    void tearDown() {
        jdbc.update("DELETE FROM genre_top_tracks");
        if (!trackIds.isEmpty()) {
            namedJdbc.update("DELETE FROM songs WHERE itunes_track_id IN (:ids)", Map.of("ids", trackIds));
        }
    }

    @Test
    void 피드_순서대로_없는_곡만_조회해_넣고_기존_곡은_덮어쓰지_않으며_영상과_미리듣기_없는_곡은_뺀다() {
        long existing = existingSong("기존 제목");
        long fresh = newTrackId();
        long video = newTrackId();
        long silent = newTrackId();
        long missing = newTrackId();
        long later = newTrackId();
        store.put(fresh, track(fresh, "새 곡"));
        ItunesResultDto videoResult = track(video, "영상");
        videoResult.setKind("music-video");
        store.put(video, videoResult);
        ItunesResultDto silentResult = track(silent, "미리듣기 없음");
        silentResult.setPreviewUrl(null);
        store.put(silent, silentResult);
        store.put(later, track(later, "뒤쪽 곡"));
        feeds.put(JAZZ, List.of(existing, fresh, video, silent, missing, later));

        GenreTopSyncService.SyncResult result = syncService.sync();

        assertThat(genreTop("JAZZ")).containsExactly(existing, fresh, later);
        assertThat(jdbc.queryForList("SELECT position FROM genre_top_tracks WHERE genre = 'JAZZ' ORDER BY position",
                Integer.class)).containsExactly(1, 2, 3);
        verify(itunesClient).lookupMany(List.of(fresh, video, silent, missing, later), null);
        Map<String, Object> kept = jdbc.queryForMap(
                "SELECT title, like_count FROM songs WHERE itunes_track_id = ?", existing);
        assertThat(kept).containsEntry("title", "기존 제목").containsEntry("like_count", 5);
        assertThat(jdbc.queryForObject("SELECT genre FROM songs WHERE itunes_track_id = ?", String.class, fresh))
                .isEqualTo("Jazz");
        assertThat(result.interrupted()).isFalse();
        assertThat(result.genresUpdated()).isEqualTo(1);
        assertThat(result.tracks()).isEqualTo(3);
    }

    @Test
    void 장르_하나에_피드가_여럿이면_순위를_번갈아_섞고_겹치는_곡은_앞의_것만_남긴다() {
        long a = existingSong("A");
        long b = existingSong("B");
        long c = existingSong("C");
        long d = existingSong("D");
        long e = existingSong("E");
        feeds.put(ROCK, List.of(a, b, c));
        feeds.put(KOREAN_ROCK, List.of(d, a, e));

        syncService.sync();

        assertThat(genreTop("ROCK")).containsExactly(a, d, b, c, e);
        verify(itunesClient, never()).lookupMany(anyList(), any());
    }

    @Test
    void J팝_인기곡은_J팝_피드의_순위대로_모은다() {
        long existing = existingSong("기존 곡");
        long fresh = newTrackId();
        ItunesResultDto track = track(fresh, "새 곡");
        track.setPrimaryGenreName("J-Pop");
        store.put(fresh, track);
        feeds.put(J_POP, List.of(fresh, existing));

        GenreTopSyncService.SyncResult result = syncService.sync();

        assertThat(genreTop("JPOP")).containsExactly(fresh, existing);
        assertThat(result.genresUpdated()).isEqualTo(1);
    }

    @Test
    void 내린_곡은_목록에_올리지_않는다() {
        long active = existingSong("살아 있는 곡");
        long removed = existingSong("내린 곡");
        jdbc.update("UPDATE songs SET catalog_status = 'REMOVED' WHERE itunes_track_id = ?", removed);
        feeds.put(JAZZ, List.of(removed, active));

        syncService.sync();

        assertThat(genreTop("JAZZ")).containsExactly(active);
    }

    @Test
    void 피드가_비면_기존_목록을_그대로_둔다() {
        long old = existingSong("어제 곡");
        feeds.put(JAZZ, List.of(old));
        syncService.sync();
        feeds.put(JAZZ, List.of());

        GenreTopSyncService.SyncResult result = syncService.sync();

        assertThat(genreTop("JAZZ")).containsExactly(old);
        assertThat(result.genresUpdated()).isZero();
        assertThat(result.interrupted()).isFalse();
    }

    @Test
    void 피드_조회가_실패하면_기존_목록을_두고_남은_장르는_다음_실행으로_넘긴다() {
        long old = existingSong("어제 곡");
        feeds.put(JAZZ, List.of(old));
        syncService.sync();
        reset(feedClient);
        stubFeeds();
        when(feedClient.fetchTopSongIds(JAZZ)).thenThrow(new ResourceAccessException("down"));

        GenreTopSyncService.SyncResult result = syncService.sync();

        assertThat(result.interrupted()).isTrue();
        assertThat(genreTop("JAZZ")).containsExactly(old);
        // 장르 순서상 재즈 다음인 클래식은 이번 실행에서 부르지 않음
        verify(feedClient, never()).fetchTopSongIds(CLASSICAL);
    }

    @Test
    void 피드를_번갈아_섞을_때_상한까지만_담는다() {
        List<Long> merged = GenreTopSyncService.interleave(List.of(List.of(1L, 2L, 3L), List.of(4L), List.of()), 3);

        assertThat(merged).containsExactly(1L, 4L, 2L);
    }

    private List<Long> genreTop(String genre) {
        return jdbc.queryForList("""
                SELECT song.itunes_track_id FROM genre_top_tracks top JOIN songs song ON song.id = top.song_id
                WHERE top.genre = ? ORDER BY top.position
                """, Long.class, genre);
    }

    private long existingSong(String title) {
        long trackId = newTrackId();
        jdbc.update("""
                INSERT INTO songs (itunes_track_id, title, artist, release_year, like_count, average_rating, review_count)
                VALUES (?, ?, '기존 가수', 2001, 5, 0, 0)
                """, trackId, title);
        return trackId;
    }

    private long newTrackId() {
        long id = IDS.incrementAndGet();
        trackIds.add(id);
        return id;
    }

    private static ItunesResultDto track(long trackId, String title) {
        ItunesResultDto track = new ItunesResultDto();
        track.setWrapperType("track");
        track.setKind("song");
        track.setArtistId(trackId + 1);
        track.setArtistName("가수 " + trackId);
        track.setTrackId(trackId);
        track.setTrackName(title);
        track.setCollectionId(trackId * 10);
        track.setCollectionName("음반 " + trackId);
        track.setTrackViewUrl("https://music.apple.com/us/album/test/" + trackId * 10 + "?i=" + trackId);
        track.setPrimaryGenreName("Jazz");
        track.setReleaseDate("2019-03-01T08:00:00Z");
        track.setPreviewUrl("https://audio-ssl.itunes.apple.com/test/" + trackId + ".m4a");
        return track;
    }
}
