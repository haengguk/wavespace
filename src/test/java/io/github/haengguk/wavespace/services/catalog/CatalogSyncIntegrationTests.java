package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.ChartEntry;
import io.github.haengguk.wavespace.models.ChartType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ChartEntryRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.AppleChartClient.ChartFeed;
import io.github.haengguk.wavespace.services.catalog.AppleChartClient.ChartFeedEntry;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService.SyncResult;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.ResourceAccessException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@PostgreSqlIntegrationTest
class CatalogSyncIntegrationTests {

    // 다른 테스트가 남긴 곡과 겹치지 않도록 ID 범위를 따로 잡는다.
    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000);
    private static final LocalDateTime FETCHED_AT = LocalDateTime.of(2026, 11, 30, 16, 4, 20);

    @MockitoBean
    private AppleChartClient chartClient;
    @MockitoBean
    private ItunesClient itunesClient;

    @Autowired
    private CatalogSyncService syncService;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ChartEntryRepository chartEntryRepository;
    @Autowired
    private PlatformTransactionManager transactionManager;

    @BeforeEach
    void setUp() {
        chartEntryRepository.deleteAllInBatch();
        reset(chartClient, itunesClient);
        // 따로 지정하지 않은 차트는 비어 있는 피드를 돌려준다.
        when(chartClient.fetch(anyString(), any(), anyInt())).thenReturn(new ChartFeed(FETCHED_AT, List.of()));
        when(itunesClient.lookupMany(anyList(), anyString())).thenAnswer(invocation -> {
            List<Long> ids = invocation.getArgument(0);
            String country = invocation.getArgument(1);
            return ids.stream().map(id -> track(id, country)).toList();
        });
    }

    @AfterEach
    void tearDown() {
        // 다른 테스트가 곡을 지울 때 차트 항목이 외래 키로 막지 않도록 정리한다.
        chartEntryRepository.deleteAllInBatch();
    }

    @Test
    void 저장되지_않은_곡만_국가_스토어로_조회하고_순위대로_차트를_저장한다() {
        long[] ids = newIds(3);
        Song existing = songRepository.saveAndFlush(songOf(ids[1]));
        String existingTitle = existing.getTitle();
        stubSongFeed("KR", ids);

        SyncResult result = syncService.syncCharts();

        assertThat(result.succeededCharts()).isEqualTo(1);
        ArgumentCaptor<List<Long>> requested = ArgumentCaptor.captor();
        verify(itunesClient, times(1)).lookupMany(requested.capture(), eq("KR"));
        assertThat(requested.getValue()).containsExactly(ids[0], ids[2]);

        List<ChartEntry> entries = chartEntryRepository
                .findByCountryAndChartTypeOrderByRankAsc("KR", ChartType.SONGS);
        assertThat(entries).extracting(ChartEntry::getRank).containsExactly(1, 2, 3);
        assertThat(entries).extracting(entry -> entry.getSong().getItunesTrackId())
                .containsExactly(ids[0], ids[1], ids[2]);
        assertThat(entries).allSatisfy(entry -> assertThat(entry.getFetchedAt()).isEqualTo(FETCHED_AT));

        Song created = songRepository.findByItunesTrackId(ids[0]).orElseThrow();
        assertThat(created.getStoreCountry()).isEqualTo("KR");
        assertThat(created.getStoreUrl()).contains("/kr/");
        assertThat(created.getItunesArtistId()).isEqualTo(777L);
        assertThat(songRepository.findByItunesTrackId(ids[1]).orElseThrow().getTitle()).isEqualTo(existingTitle);
    }

    @Test
    void 다시_동기화하면_차트를_교체하고_이미_있는_곡은_조회하지_않는다() {
        long[] ids = newIds(3);
        stubSongFeed("KR", ids);
        syncService.syncCharts();
        reset(itunesClient);
        long[] next = {ids[2], ids[0]};
        stubSongFeed("KR", next);

        syncService.syncCharts();

        verify(itunesClient, never()).lookupMany(anyList(), anyString());
        List<ChartEntry> entries = chartEntryRepository
                .findByCountryAndChartTypeOrderByRankAsc("KR", ChartType.SONGS);
        assertThat(entries).extracting(entry -> entry.getSong().getItunesTrackId())
                .containsExactly(ids[2], ids[0]);
    }

    @Test
    void 피드를_받지_못하면_기존_차트를_그대로_둔다() {
        long[] ids = newIds(2);
        stubSongFeed("KR", ids);
        syncService.syncCharts();
        when(chartClient.fetch(eq("KR"), eq(ChartType.SONGS), anyInt()))
                .thenThrow(new ResourceAccessException("timeout"));

        SyncResult result = syncService.syncCharts();

        assertThat(result.failedCharts()).isPositive();
        assertThat(chartEntryRepository.findByCountryAndChartTypeOrderByRankAsc("KR", ChartType.SONGS)).hasSize(2);
    }

    @Test
    void 곡_조회가_실패하면_새_곡도_차트도_바꾸지_않는다() {
        long[] oldIds = newIds(2);
        stubSongFeed("KR", oldIds);
        syncService.syncCharts();
        long[] newer = newIds(2);
        stubSongFeed("KR", newer);
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenThrow(new ResourceAccessException("timeout"));

        syncService.syncCharts();

        assertThat(songRepository.findByItunesTrackId(newer[0])).isEmpty();
        assertThat(chartEntryRepository.findByCountryAndChartTypeOrderByRankAsc("KR", ChartType.SONGS))
                .extracting(entry -> entry.getSong().getItunesTrackId())
                .containsExactly(oldIds[0], oldIds[1]);
    }

    @Test
    void 한_차트가_실패해도_다른_차트는_갱신한다() {
        long[] krIds = newIds(2);
        long[] usIds = newIds(2);
        stubSongFeed("KR", krIds);
        stubSongFeed("US", usIds);
        when(chartClient.fetch(eq("KR"), eq(ChartType.SONGS), anyInt()))
                .thenThrow(new ResourceAccessException("timeout"));

        SyncResult result = syncService.syncCharts();

        assertThat(result.succeededCharts()).isEqualTo(1);
        assertThat(chartEntryRepository.findByCountryAndChartTypeOrderByRankAsc("KR", ChartType.SONGS)).isEmpty();
        assertThat(chartEntryRepository.findByCountryAndChartTypeOrderByRankAsc("US", ChartType.SONGS)).hasSize(2);
        verify(itunesClient).lookupMany(anyList(), eq("US"));
    }

    @Test
    void 곡_조회는_50개씩_나누어_호출한다() {
        long[] ids = newIds(120);
        stubSongFeed("US", ids);

        syncService.syncCharts();

        ArgumentCaptor<List<Long>> requested = ArgumentCaptor.captor();
        verify(itunesClient, times(3)).lookupMany(requested.capture(), eq("US"));
        assertThat(requested.getAllValues()).extracting(List::size).containsExactly(50, 50, 20);
        assertThat(chartEntryRepository.findByCountryAndChartTypeOrderByRankAsc("US", ChartType.SONGS)).hasSize(120);
    }

    @Test
    void 요청으로_내린_곡은_차트에_올리지_않는다() {
        long[] ids = newIds(3);
        Song removed = songOf(ids[1]);
        removed.setCatalogStatus(CatalogStatus.REMOVED);
        songRepository.saveAndFlush(removed);
        stubSongFeed("KR", ids);

        syncService.syncCharts();

        assertThat(chartEntryRepository.findByCountryAndChartTypeOrderByRankAsc("KR", ChartType.SONGS))
                .extracting(entry -> entry.getSong().getItunesTrackId())
                .containsExactly(ids[0], ids[2]);
    }

    @Test
    void 앨범_차트는_조회_없이_피드_값을_그대로_저장한다() {
        when(chartClient.fetch(eq("US"), eq(ChartType.ALBUMS), anyInt())).thenReturn(new ChartFeed(FETCHED_AT, List.of(
                new ChartFeedEntry(900L, "앨범 하나", "가수 하나", "https://img/1.jpg", "https://store/1"),
                new ChartFeedEntry(900L, "중복", "중복", null, null),
                new ChartFeedEntry(901L, "앨범 둘", "가수 둘", null, null))));

        syncService.syncCharts();

        List<ChartEntry> entries = chartEntryRepository.findByCountryAndChartTypeOrderByRankAsc("US", ChartType.ALBUMS);
        assertThat(entries).extracting(ChartEntry::getItunesCollectionId).containsExactly(900L, 901L);
        assertThat(entries.get(0).getTitle()).isEqualTo("앨범 하나");
        assertThat(entries.get(0).getArtistName()).isEqualTo("가수 하나");
        assertThat(entries.get(0).getStoreUrl()).isEqualTo("https://store/1");
        assertThat(entries.get(0).getSong()).isNull();
        verify(itunesClient, never()).lookupMany(anyList(), anyString());
    }

    @Test
    void 열보다_긴_이름이_섞여도_곡_차트와_앨범_차트를_저장한다() {
        long[] ids = newIds(2);
        stubSongFeed("KR", ids);
        ItunesResultDto longName = track(ids[0], "KR");
        longName.setArtistName("가".repeat(377));
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenReturn(List.of(longName, track(ids[1], "KR")));
        when(chartClient.fetch(eq("US"), eq(ChartType.ALBUMS), anyInt())).thenReturn(new ChartFeed(FETCHED_AT, List.of(
                new ChartFeedEntry(900L, "앨".repeat(261), "가".repeat(377), "https://img/" + "a".repeat(255),
                        "https://store/" + "a".repeat(512)))));

        SyncResult result = syncService.syncCharts();

        // 피드가 빈 나머지 두 차트는 실패로 셈
        assertThat(result.succeededCharts()).isEqualTo(2);
        assertThat(chartEntryRepository.findByCountryAndChartTypeOrderByRankAsc("KR", ChartType.SONGS)).hasSize(2);
        assertThat(songRepository.findByItunesTrackId(ids[0]).orElseThrow().getArtist()).isEqualTo("가".repeat(255));
        ChartEntry album = chartEntryRepository.findByCountryAndChartTypeOrderByRankAsc("US", ChartType.ALBUMS).get(0);
        assertThat(album.getTitle()).isEqualTo("앨".repeat(255));
        assertThat(album.getArtistName()).isEqualTo("가".repeat(255));
        assertThat(album.getImageUrl()).isNull();
        assertThat(album.getStoreUrl()).isNull();
    }

    @Test
    void 트랜잭션_안에서는_동기화를_호출할_수_없다() {
        TransactionTemplate transactionTemplate = new TransactionTemplate(transactionManager);

        assertThatThrownBy(() -> transactionTemplate.executeWithoutResult(status -> syncService.syncCharts()))
                .isInstanceOf(IllegalTransactionStateException.class);
    }

    private long[] newIds(int count) {
        return LongStream.generate(IDS::incrementAndGet).limit(count).toArray();
    }

    private void stubSongFeed(String country, long[] ids) {
        List<ChartFeedEntry> entries = LongStream.of(ids)
                .mapToObj(id -> new ChartFeedEntry(id, "곡 " + id, "가수", null, null))
                .toList();
        when(chartClient.fetch(eq(country), eq(ChartType.SONGS), anyInt()))
                .thenReturn(new ChartFeed(FETCHED_AT, entries));
    }

    private ItunesResultDto track(long id, String country) {
        ItunesResultDto result = new ItunesResultDto();
        result.setTrackId(id);
        result.setArtistId(777L);
        result.setCollectionId(888L);
        result.setTrackName("조회한 곡 " + id);
        result.setArtistName("가수");
        result.setCollectionName("앨범");
        result.setPrimaryGenreName("K-Pop");
        result.setReleaseDate("2026-01-01T00:00:00Z");
        result.setTrackViewUrl("https://music.apple.com/" + country.toLowerCase() + "/album/x/888?i=" + id);
        return result;
    }

    private Song songOf(long trackId) {
        return track(trackId, "US").toSong();
    }
}
