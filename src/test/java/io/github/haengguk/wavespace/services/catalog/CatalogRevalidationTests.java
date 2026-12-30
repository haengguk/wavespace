package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogSyncProperties;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService.RevalidationResult;
import io.github.haengguk.wavespace.services.catalog.CatalogSyncService.StopReason;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.web.client.ResourceAccessException;

import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 호출을 나누는 규칙 확인. 저장 결과는 CatalogRevalidationIntegrationTests에서 확인
class CatalogRevalidationTests {

    private record Call(String country, List<Long> ids) {
    }

    private final ItunesClient itunesClient = mock(ItunesClient.class);
    private final CatalogSongWriter songWriter = mock(CatalogSongWriter.class);
    private final SongRepository songRepository = mock(SongRepository.class);

    private final List<Call> calls = new ArrayList<>();
    private final List<List<Long>> saves = new ArrayList<>();
    private final Set<Long> unavailable = new HashSet<>();
    // 첫 조회에서만 빠지는 곡과 언제나 없는 곡
    private final Set<Long> missingOnce = new HashSet<>();
    private final Set<Long> gone = new HashSet<>();
    // 저장하면 오류가 나는 곡
    private final Set<Long> unsavable = new HashSet<>();

    @BeforeEach
    void setUp() {
        when(itunesClient.lookupMany(anyList(), any())).thenAnswer(invocation -> {
            List<Long> ids = List.copyOf(invocation.<List<Long>>getArgument(0));
            calls.add(new Call(invocation.getArgument(1), ids));
            List<ItunesResultDto> found = ids.stream()
                    .filter(id -> !gone.contains(id) && !missingOnce.contains(id))
                    .map(CatalogRevalidationTests::track)
                    .toList();
            ids.forEach(missingOnce::remove);
            return found;
        });
        when(songWriter.apply(anyList(), anyMap(), any())).thenAnswer(invocation -> {
            List<Long> ids = List.copyOf(invocation.<List<Long>>getArgument(0));
            Map<Long, Song> fresh = invocation.getArgument(1);
            if (ids.stream().anyMatch(unsavable::contains)) {
                throw new DataIntegrityViolationException("value too long");
            }
            saves.add(ids);
            List<Long> lost = ids.stream().filter(id -> !fresh.containsKey(id)).toList();
            unavailable.addAll(lost);
            return new CatalogSongWriter.Outcome(ids.size() - lost.size(), lost.size());
        });
    }

    @Test
    void 처음_빠진_곡은_같은_스토어를_한_번_더_조회해_또_없을_때만_내린다() {
        candidates(songs("US", 1, 4));
        missingOnce.add(2L);
        gone.add(3L);

        RevalidationResult result = service(10).revalidate(10);

        assertThat(calls).containsExactly(new Call("US", List.of(1L, 2L, 3L, 4L)), new Call("US", List.of(2L, 3L)));
        assertThat(unavailable).containsExactly(3L);
        assertThat(result).isEqualTo(new RevalidationResult(2, 3, 1, 2, 1, 0, null, null));
    }

    @Test
    void 첫_조회는_빠진_곡을_다시_볼_호출을_남기고_이미_잡은_묶음의_빈자리는_다음_곡으로_채운다() {
        // US를 처음 조회하면 다시 볼 호출까지 두 번이 더 필요해 상한 3을 넘음
        candidates(songs("KR", 1, 15), songs("US", 101, 102), songs("KR", 16, 30));
        gone.add(1L);

        RevalidationResult result = service(10).revalidate(3);

        assertThat(calls).containsExactly(
                new Call("KR", ids(1, 10)), new Call("KR", ids(11, 20)), new Call("KR", List.of(1L)));
        assertThat(unavailable).containsExactly(1L);
        assertThat(result.calls()).isEqualTo(3);
    }

    @Test
    void 스토어마다_다시_볼_호출을_하나씩_남긴다() {
        candidates(songs("KR", 1, 30), songs("US", 101, 130));
        gone.addAll(List.of(1L, 101L));

        service(10).revalidate(6);

        // KR이 네 번을 써도 US의 두 번이 남아 있어야 하므로 KR 첫 조회는 세 번까지
        assertThat(calls).extracting(Call::country).containsExactly("KR", "KR", "KR", "US", "KR", "US");
        assertThat(unavailable).containsExactlyInAnyOrder(1L, 101L);
    }

    @Test
    void 호출이_모자라면_빠진_곡을_바꾸지_않고_나라마다_번갈아_확인한다() {
        candidates(songs("KR", 1, 10), songs("US", 101, 110));
        // 두 스토어에서 각각 9곡이 빠져 묶음 5로는 나라마다 두 번씩 다시 봐야 함
        gone.addAll(ids(2, 5));
        gone.addAll(ids(7, 10));
        gone.addAll(ids(102, 105));
        gone.addAll(ids(107, 110));

        RevalidationResult result = service(5).revalidate(6);

        assertThat(calls.subList(4, 6)).extracting(Call::country).containsExactly("KR", "US");
        assertThat(result.missing()).isEqualTo(16);
        assertThat(result.unavailable()).isEqualTo(10);
        assertThat(saves.stream().flatMap(List::stream)).doesNotContain(8L, 9L, 10L, 108L, 109L, 110L);
        assertThat(result.stopReason()).isNull();
    }

    @Test
    void 상한이_1이어도_첫_조회는_하고_빠진_곡은_그대로_둔다() {
        candidates(songs("KR", 1, 10));
        gone.add(1L);

        RevalidationResult result = service(5).revalidate(1);

        assertThat(calls).containsExactly(new Call("KR", ids(1, 5)));
        assertThat(result).isEqualTo(new RevalidationResult(1, 4, 0, 1, 0, 0, null, null));
        assertThat(saves).containsExactly(ids(2, 5));
    }

    @Test
    void 스토어를_모르는_곡은_KR의_빠진_곡과_함께_다시_보고_누락_집계에서_뺀다() {
        candidates(songs(null, 1, 3), songs("KR", 11, 13));
        missingOnce.addAll(List.of(2L, 12L));

        RevalidationResult result = service(10).revalidate(10);

        assertThat(calls).containsExactly(new Call(null, ids(1, 3)), new Call("KR", ids(11, 13)),
                new Call("KR", List.of(2L, 12L)));
        assertThat(result).isEqualTo(new RevalidationResult(3, 6, 0, 1, 1, 0, null, null));
    }

    @Test
    void 두_번째_조회가_실패하면_첫_조회_결과만_남기고_중단한다() {
        candidates(songs("KR", 1, 5));
        when(itunesClient.lookupMany(ids(1, 5), "KR")).thenReturn(List.of(track(1), track(2), track(3), track(4)));
        when(itunesClient.lookupMany(List.of(5L), "KR")).thenThrow(new ResourceAccessException("timeout"));

        RevalidationResult result = service(5).revalidate(10);

        assertThat(result).isEqualTo(new RevalidationResult(2, 4, 0, 1, 0, 0, StopReason.LOOKUP_FAILED, null));
        assertThat(saves).containsExactly(ids(1, 4));
    }

    @Test
    void 저장은_50곡씩_나눈다() {
        candidates(songs("KR", 1, 120));

        service(200).revalidate(2);

        assertThat(calls).hasSize(1);
        assertThat(saves).extracting(List::size).containsExactly(50, 50, 20);
    }

    @Test
    void 저장할_수_없는_곡만_확인_시각을_남기고_건너뛰며_나머지는_계속_저장한다() {
        candidates(songs("KR", 1, 120));
        unsavable.add(7L);

        RevalidationResult result = service(200).revalidate(2);

        assertThat(result).isEqualTo(new RevalidationResult(1, 119, 0, 0, 0, 1, null, null));
        assertThat(saves.stream().flatMap(List::stream)).hasSize(119).doesNotContain(7L);
        // 문제 곡이 없는 묶음은 한 곡씩 나누지 않음
        assertThat(saves.subList(49, 51)).containsExactly(ids(51, 100), ids(101, 120));
        verify(songWriter).stamp(eq(List.of(7L)), any());
    }

    @Test
    void 곡과_상관없는_저장_실패면_조회_실패와_구분해_중단한다() {
        candidates(songs("KR", 1, 120));
        when(songWriter.apply(eq(ids(51, 100)), anyMap(), any())).thenThrow(new CannotAcquireLockException("lock"));

        RevalidationResult result = service(200).revalidate(2);

        assertThat(result).isEqualTo(new RevalidationResult(1, 50, 0, 0, 0, 0, StopReason.SAVE_FAILED, null));
        assertThat(saves).containsExactly(ids(1, 50));
    }

    private CatalogSyncService service(int batchSize) {
        CatalogSyncProperties properties = new Binder(new MapConfigurationPropertySource(
                Map.of("app.catalog.sync.revalidate-batch-size", String.valueOf(batchSize))))
                .bindOrCreate("app.catalog.sync", CatalogSyncProperties.class);
        ThrottledCaller caller = new ThrottledCaller("테스트", Duration.ZERO, Duration.ZERO, 0, Duration.ZERO);
        return new CatalogSyncService(mock(AppleChartClient.class), itunesClient, mock(CatalogChartWriter.class),
                songWriter, songRepository, caller, caller, properties);
    }

    @SafeVarargs
    private void candidates(List<Song>... groups) {
        List<Song> all = List.of(groups).stream().flatMap(List::stream).toList();
        when(songRepository.findRevalidationCandidates(any())).thenAnswer(invocation -> {
            PageRequest page = invocation.getArgument(0);
            return all.stream().limit(page.getPageSize()).toList();
        });
    }

    private static List<Song> songs(String store, long first, long last) {
        return ids(first, last).stream().map(id -> {
            Song song = new Song();
            song.setItunesTrackId(id);
            song.setStoreCountry(store);
            return song;
        }).toList();
    }

    private static List<Long> ids(long first, long last) {
        return LongStream.rangeClosed(first, last).boxed().toList();
    }

    private static ItunesResultDto track(long id) {
        ItunesResultDto result = new ItunesResultDto();
        result.setTrackId(id);
        result.setTrackName("곡 " + id);
        return result;
    }
}
