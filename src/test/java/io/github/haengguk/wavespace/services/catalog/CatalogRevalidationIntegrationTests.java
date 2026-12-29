package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService.RevalidationResult;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService.StopReason;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.ResourceAccessException;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@PostgreSqlIntegrationTest
class CatalogRevalidationIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 500);
    // 다른 테스트가 남긴 곡보다 항상 오래된 시각이라 재검증 순서에서 앞에 선다.
    private static final LocalDateTime LONG_AGO = LocalDateTime.of(2000, 1, 1, 0, 0);

    @MockitoBean
    private ItunesClient itunesClient;

    @Autowired
    private CatalogSyncService syncService;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final Map<Long, String> otherStatuses = new HashMap<>();

    @BeforeEach
    void setUp() {
        reset(itunesClient);
        // 다른 테스트가 남긴 곡이 후보에 끼어들지 않게 이번 테스트 동안만 후보에서 뺀다.
        jdbcTemplate.query("select id, catalog_status from songs where catalog_status <> 'REMOVED'",
                rs -> {
                    otherStatuses.put(rs.getLong("id"), rs.getString("catalog_status"));
                });
        jdbcTemplate.update("update songs set catalog_status = 'REMOVED' where catalog_status <> 'REMOVED'");
    }

    @AfterEach
    void tearDown() {
        otherStatuses.forEach((id, status) ->
                jdbcTemplate.update("update songs set catalog_status = ? where id = ?", status, id));
        otherStatuses.clear();
    }

    @Test
    void 스토어에서_사라진_곡은_숨기고_남은_곡은_정보를_갱신하며_통계는_유지한다() {
        Song alive = saveOld(newId(), "KR");
        alive.applyReviewStats(3, 4.0);
        alive.increaseLikeCount();
        songRepository.saveAndFlush(alive);
        Song gone = saveOld(newId(), "KR");
        gone.applyReviewStats(2, 5.0);
        songRepository.saveAndFlush(gone);
        ItunesResultDto fresh = track(alive.getItunesTrackId(), "KR");
        fresh.setTrackName("바뀐 제목");
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenReturn(List.of(fresh));

        RevalidationResult result = syncService.revalidate(5);

        assertThat(result.updated()).isEqualTo(1);
        assertThat(result.unavailable()).isEqualTo(1);
        Song updated = songRepository.findByItunesTrackId(alive.getItunesTrackId()).orElseThrow();
        assertThat(updated.getTitle()).isEqualTo("바뀐 제목");
        assertThat(updated.getCatalogStatus()).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(updated.getMetadataCheckedAt()).isAfter(LONG_AGO);
        assertThat(updated.getReviewCount()).isEqualTo(3);
        assertThat(updated.getLikeCount()).isEqualTo(1);
        Song hidden = songRepository.findByItunesTrackId(gone.getItunesTrackId()).orElseThrow();
        assertThat(hidden.getCatalogStatus()).isEqualTo(CatalogStatus.UNAVAILABLE);
        assertThat(hidden.getReviewCount()).isEqualTo(2);
        assertThat(hidden.getMetadataCheckedAt()).isAfter(LONG_AGO);
    }

    @Test
    void 사라졌던_곡이_다시_나타나면_복구한다() {
        Song song = newSong(newId(), "KR");
        song.setCatalogStatus(CatalogStatus.UNAVAILABLE);
        songRepository.saveAndFlush(song);
        Song other = saveOld(newId(), "KR");
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenReturn(List.of(
                track(song.getItunesTrackId(), "KR"), track(other.getItunesTrackId(), "KR")));

        syncService.revalidate(5);

        assertThat(songRepository.findByItunesTrackId(song.getItunesTrackId()).orElseThrow().getCatalogStatus())
                .isEqualTo(CatalogStatus.ACTIVE);
    }

    @Test
    void 요청으로_내린_곡은_조회하지도_되살리지도_않는다() {
        Song removed = newSong(newId(), "KR");
        removed.setCatalogStatus(CatalogStatus.REMOVED);
        songRepository.saveAndFlush(removed);
        Song normal = saveOld(newId(), "KR");
        when(itunesClient.lookupMany(anyList(), eq("KR")))
                .thenReturn(List.of(track(normal.getItunesTrackId(), "KR")));

        syncService.revalidate(5);

        ArgumentCaptor<List<Long>> requested = ArgumentCaptor.captor();
        verify(itunesClient).lookupMany(requested.capture(), eq("KR"));
        assertThat(requested.getValue()).doesNotContain(removed.getItunesTrackId());
        assertThat(songRepository.findByItunesTrackId(removed.getItunesTrackId()).orElseThrow().getCatalogStatus())
                .isEqualTo(CatalogStatus.REMOVED);
    }

    @Test
    void 조회_결과가_통째로_비면_상태를_바꾸지_않고_확인_시각만_남긴다() {
        Song first = saveOld(newId(), "KR");
        Song second = saveOld(newId(), "KR");
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenReturn(List.of());

        RevalidationResult result = syncService.revalidate(5);

        assertThat(result.unavailable()).isZero();
        for (Song song : List.of(first, second)) {
            Song stored = songRepository.findByItunesTrackId(song.getItunesTrackId()).orElseThrow();
            assertThat(stored.getCatalogStatus()).isEqualTo(CatalogStatus.ACTIVE);
            assertThat(stored.getMetadataCheckedAt()).isAfter(LONG_AGO);
        }
    }

    @Test
    void 조회가_실패하면_상태를_바꾸지_않고_실행을_접는다() {
        Song song = saveOld(newId(), "KR");
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenThrow(new ResourceAccessException("timeout"));

        RevalidationResult result = syncService.revalidate(5);

        assertThat(result.updated()).isZero();
        assertThat(result.unavailable()).isZero();
        Song stored = songRepository.findByItunesTrackId(song.getItunesTrackId()).orElseThrow();
        assertThat(stored.getCatalogStatus()).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(stored.getMetadataCheckedAt()).isEqualTo(LONG_AGO);
    }

    @Test
    void 스토어를_모르는_곡은_기본_스토어에_없어도_KR_스토어까지_확인한_뒤에_내린다() {
        Song foundInDefault = saveOld(newId(), null);
        Song foundInKorea = saveOld(newId(), null);
        Song nowhere = saveOld(newId(), null);
        when(itunesClient.lookupMany(anyList(), eq(null)))
                .thenReturn(List.of(track(foundInDefault.getItunesTrackId(), "US")));
        when(itunesClient.lookupMany(anyList(), eq("KR")))
                .thenReturn(List.of(track(foundInKorea.getItunesTrackId(), "KR")));

        RevalidationResult result = syncService.revalidate(5);

        assertThat(result.calls()).isEqualTo(2);
        assertThat(statusOf(foundInDefault)).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(statusOf(foundInKorea)).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(statusOf(nowhere)).isEqualTo(CatalogStatus.UNAVAILABLE);
        assertThat(songRepository.findByItunesTrackId(foundInKorea.getItunesTrackId()).orElseThrow().getStoreCountry())
                .isEqualTo("KR");
    }

    @Test
    void 호출_횟수_상한을_넘지_않고_오래_확인하지_않은_곡부터_처리한다() {
        long[] ids = newIds(210);
        for (int index = 0; index < ids.length; index++) {
            Song song = newSong(ids[index], "KR");
            // 뒤쪽 곡일수록 더 최근에 확인한 것으로 둬 앞쪽 곡이 먼저 선택되게 한다.
            song.setMetadataCheckedAt(LONG_AGO.plusMinutes(index));
            songRepository.save(song);
        }
        songRepository.flush();
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenAnswer(invocation -> {
            List<Long> requested = invocation.getArgument(0);
            return requested.stream().map(id -> track(id, "KR")).toList();
        });

        RevalidationResult result = syncService.revalidate(2);

        // 두 번 중 한 번은 빠진 곡을 다시 조회할 몫이라 첫 조회는 한 번
        assertThat(result.calls()).isEqualTo(1);
        verify(itunesClient, times(1)).lookupMany(anyList(), eq("KR"));
        assertThat(result.updated()).isEqualTo(200);
        assertThat(songRepository.findByItunesTrackId(ids[0]).orElseThrow().getMetadataCheckedAt())
                .isAfter(LocalDateTime.now().minusMinutes(5));
        assertThat(songRepository.findByItunesTrackId(ids[200]).orElseThrow().getMetadataCheckedAt())
                .isEqualTo(LONG_AGO.plusMinutes(200));
    }

    @Test
    void 처음_빠졌다가_다시_조회해_나온_곡은_숨기지_않는다() {
        Song found = saveOld(newId(), "KR");
        Song late = saveOld(newId(), "KR");
        when(itunesClient.lookupMany(anyList(), eq("KR")))
                .thenReturn(List.of(track(found.getItunesTrackId(), "KR")))
                .thenReturn(List.of(track(late.getItunesTrackId(), "KR")));

        RevalidationResult result = syncService.revalidate(5);

        verify(itunesClient).lookupMany(List.of(late.getItunesTrackId()), "KR");
        assertThat(result.missing()).isEqualTo(1);
        assertThat(result.recovered()).isEqualTo(1);
        assertThat(statusOf(late)).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(checkedAtOf(late)).isAfter(LONG_AGO);
    }

    @Test
    void 다시_조회하다_실패하면_빠진_곡의_상태와_확인_시각을_그대로_둔다() {
        Song found = saveOld(newId(), "KR");
        Song missing = saveOld(newId(), "KR");
        when(itunesClient.lookupMany(anyList(), eq("KR")))
                .thenReturn(List.of(track(found.getItunesTrackId(), "KR")))
                .thenThrow(new ResourceAccessException("timeout"));

        RevalidationResult result = syncService.revalidate(5);

        assertThat(result.stopReason()).isEqualTo(StopReason.LOOKUP_FAILED);
        assertThat(checkedAtOf(found)).isAfter(LONG_AGO);
        assertThat(statusOf(missing)).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(checkedAtOf(missing)).isEqualTo(LONG_AGO);
    }

    @Test
    void 다시_조회하는_사이_요청으로_내린_곡은_내린_상태를_유지한다() {
        Song found = saveOld(newId(), "KR");
        Song removed = saveOld(newId(), "KR");
        when(itunesClient.lookupMany(anyList(), eq("KR")))
                .thenReturn(List.of(track(found.getItunesTrackId(), "KR")))
                .thenAnswer(invocation -> {
                    jdbcTemplate.update("update songs set catalog_status = 'REMOVED' where id = ?", removed.getId());
                    return List.of();
                });

        syncService.revalidate(5);

        assertThat(statusOf(removed)).isEqualTo(CatalogStatus.REMOVED);
    }

    @Test
    void 호출_상한이_0이면_조회하지_않는다() {
        saveOld(newId(), "KR");

        RevalidationResult result = syncService.revalidate(0);

        assertThat(result.calls()).isZero();
        verify(itunesClient, never()).lookupMany(anyList(), any());
    }

    private CatalogStatus statusOf(Song song) {
        return songRepository.findByItunesTrackId(song.getItunesTrackId()).orElseThrow().getCatalogStatus();
    }

    private LocalDateTime checkedAtOf(Song song) {
        return songRepository.findByItunesTrackId(song.getItunesTrackId()).orElseThrow().getMetadataCheckedAt();
    }

    @Test
    void 아티스트_이름이_열보다_길어도_잘라서_저장하고_뒤에_있는_곡까지_확인한다() {
        Song longName = saveOld(newId(), "KR");
        Song next = saveOld(newId(), "KR");
        ItunesResultDto fresh = track(longName.getItunesTrackId(), "KR");
        fresh.setArtistName("가".repeat(377));
        when(itunesClient.lookupMany(anyList(), eq("KR")))
                .thenReturn(List.of(fresh, track(next.getItunesTrackId(), "KR")));

        RevalidationResult result = syncService.revalidate(5);

        assertThat(result.updated()).isEqualTo(2);
        assertThat(result.saveFailed()).isZero();
        assertThat(result.stopReason()).isNull();
        assertThat(songRepository.findByItunesTrackId(longName.getItunesTrackId()).orElseThrow().getArtist())
                .isEqualTo("가".repeat(255));
    }

    @Test
    void DB가_거부하는_곡은_정보를_그대로_두고_다음_실행의_맨_앞에서_빠진다() {
        Song broken = saveOld(newId(), "KR");
        Song next = saveOld(newId(), "KR");
        ItunesResultDto fresh = track(broken.getItunesTrackId(), "KR");
        // PostgreSQL이 받지 않는 NUL 문자
        fresh.setTrackName("깨진\u0000제목");
        when(itunesClient.lookupMany(anyList(), eq("KR")))
                .thenReturn(List.of(fresh, track(next.getItunesTrackId(), "KR")));

        RevalidationResult result = syncService.revalidate(5);

        assertThat(result.updated()).isEqualTo(1);
        assertThat(result.saveFailed()).isEqualTo(1);
        assertThat(result.stopReason()).isNull();
        Song skipped = songRepository.findByItunesTrackId(broken.getItunesTrackId()).orElseThrow();
        assertThat(skipped.getTitle()).isEqualTo(broken.getTitle());
        assertThat(skipped.getCatalogStatus()).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(skipped.getMetadataCheckedAt()).isAfter(LONG_AGO);
        assertThat(songRepository.findByItunesTrackId(next.getItunesTrackId()).orElseThrow().getMetadataCheckedAt())
                .isAfter(LONG_AGO);
    }

    private long newId() {
        return IDS.incrementAndGet();
    }

    private long[] newIds(int count) {
        return LongStream.generate(IDS::incrementAndGet).limit(count).toArray();
    }

    // 오래전에 확인한 곡으로 저장한다. store가 null이면 스토어를 모르는 기존 곡이다.
    private Song saveOld(long trackId, String store) {
        return songRepository.saveAndFlush(newSong(trackId, store));
    }

    private Song newSong(long trackId, String store) {
        Song song = track(trackId, store == null ? "US" : store).toSong();
        song.setStoreCountry(store);
        song.setMetadataCheckedAt(LONG_AGO);
        return song;
    }

    private ItunesResultDto track(long id, String country) {
        ItunesResultDto result = new ItunesResultDto();
        result.setTrackId(id);
        result.setArtistId(777L);
        result.setCollectionId(888L);
        result.setTrackName("저장된 곡 " + id);
        result.setArtistName("가수");
        result.setCollectionName("앨범");
        result.setPrimaryGenreName("K-Pop");
        result.setReleaseDate("2026-01-01T00:00:00Z");
        result.setTrackViewUrl("https://music.apple.com/" + country.toLowerCase() + "/album/x/888?i=" + id);
        return result;
    }
}
