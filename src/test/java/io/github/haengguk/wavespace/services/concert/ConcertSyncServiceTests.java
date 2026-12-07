package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.config.ConcertSyncProperties;
import io.github.haengguk.wavespace.models.ConcertDetails;
import io.github.haengguk.wavespace.models.ConcertListing;
import io.github.haengguk.wavespace.services.catalog.ThrottledCaller;
import io.github.haengguk.wavespace.services.concert.ConcertSyncService.SyncResult;
import io.github.haengguk.wavespace.services.concert.ConcertSyncService.Window;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ConcertSyncServiceTests {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-02T00:00:00Z"), SEOUL);

    private final KopisClient kopisClient = mock(KopisClient.class);
    private final ConcertWriter writer = mock(ConcertWriter.class);
    private final ConcertMatchService matchService = mock(ConcertMatchService.class);
    private final ThrottledCaller caller = new ThrottledCaller("테스트", Duration.ZERO, Duration.ofSeconds(5), 0,
            Duration.ofSeconds(60));

    private ConcertSyncService service(int maxDetailCallsPerRun) {
        ConcertSyncProperties properties = new ConcertSyncProperties(true, List.of("CCCD"), 90, 180, 31,
                maxDetailCallsPerRun, Duration.ofDays(90), "0 30 5 * * *", "Asia/Seoul");
        return new ConcertSyncService(kopisClient, writer, matchService, caller, properties, CLOCK);
    }

    @Test
    void 기간은_31일_창으로_나누고_마지막_창은_종료일에서_끝낸다() {
        List<Window> windows = ConcertSyncService.windows(LocalDate.of(2026, 9, 3), LocalDate.of(2026, 11, 10), 31);

        assertThat(windows).containsExactly(
                new Window(LocalDate.of(2026, 9, 3), LocalDate.of(2026, 10, 3)),
                new Window(LocalDate.of(2026, 10, 4), LocalDate.of(2026, 11, 3)),
                new Window(LocalDate.of(2026, 11, 4), LocalDate.of(2026, 11, 10)));
    }

    @Test
    void 기본_범위는_지난_90일부터_180일_뒤까지_아홉_창이다() {
        when(kopisClient.configured()).thenReturn(true);
        when(kopisClient.fetchConcerts(anyString(), any(), any(), anyInt(), any()))
                .thenReturn(new KopisListPage(List.of(), 0));
        when(writer.cursorDate(any())).thenReturn(Optional.empty());

        service(0).sync();

        verify(kopisClient, times(9)).fetchConcerts(eq("CCCD"), any(), any(), eq(1), any());
        verify(kopisClient).fetchConcerts("CCCD", LocalDate.of(2026, 9, 3), LocalDate.of(2026, 10, 3), 1, null);
        verify(kopisClient).fetchConcerts(eq("CCCD"), any(), eq(LocalDate.of(2027, 5, 31)), eq(1), any());
    }

    @Test
    void 상세와_시설_호출을_합쳐_실행당_상한을_넘지_않는다() {
        when(kopisClient.configured()).thenReturn(true);
        when(kopisClient.fetchConcerts(anyString(), any(), any(), anyInt(), any()))
                .thenReturn(new KopisListPage(List.of(), 0));
        when(writer.cursorDate(any())).thenReturn(Optional.empty());
        when(writer.findDetailPending(any(), any(), anyInt())).thenReturn(List.of("PF1", "PF2", "PF3", "PF4"));
        when(writer.venueFetchedAt("FC1")).thenReturn(Optional.empty());
        for (String kopisId : List.of("PF1", "PF2", "PF3", "PF4")) {
            when(kopisClient.fetchConcert(kopisId)).thenReturn(Optional.of(detail(kopisId)));
        }
        when(kopisClient.fetchVenue("FC1")).thenReturn(Optional.empty());

        SyncResult result = service(4).sync();

        // PF1은 상세와 시설 두 번, PF2는 같은 시설이라 상세 한 번. 남은 한 번으로는 PF3을 시작하지 않음
        assertThat(result.detailed()).isEqualTo(2);
        assertThat(result.venues()).isEqualTo(1);
        verify(kopisClient, never()).fetchConcert("PF3");
        verify(kopisClient, times(1)).fetchVenue("FC1");
    }

    @Test
    void 상세_조회가_실패하면_이번_실행의_나머지_상세를_받지_않는다() {
        when(kopisClient.configured()).thenReturn(true);
        when(kopisClient.fetchConcerts(anyString(), any(), any(), anyInt(), any()))
                .thenReturn(new KopisListPage(List.of(), 0));
        when(writer.cursorDate(any())).thenReturn(Optional.empty());
        when(writer.findDetailPending(any(), any(), anyInt())).thenReturn(List.of("PF1", "PF2"));
        when(kopisClient.fetchConcert("PF1")).thenThrow(new KopisException("03", "KOPIS 결과 코드 03"));

        SyncResult result = service(500).sync();

        assertThat(result.listed()).isTrue();
        assertThat(result.detailed()).isZero();
        verify(kopisClient, never()).fetchConcert("PF2");
    }

    @Test
    void 목록_조회가_실패해도_저장된_공연으로_매칭한다() {
        when(kopisClient.configured()).thenReturn(true);
        when(kopisClient.fetchConcerts(anyString(), any(), any(), anyInt(), any()))
                .thenThrow(new KopisException("03", "KOPIS 결과 코드 03"));
        when(writer.cursorDate(any())).thenReturn(Optional.empty());

        service(500).sync();

        verify(matchService).matchSince(LocalDate.of(2026, 9, 3));
    }

    @Test
    void 서비스_키가_없으면_아무것도_호출하지_않는다() {
        when(kopisClient.configured()).thenReturn(false);

        SyncResult result = service(500).sync();

        assertThat(result.listed()).isFalse();
        verify(kopisClient, never()).fetchConcerts(anyString(), any(), any(), anyInt(), any());
        verifyNoInteractions(writer, matchService);
    }

    @Test
    void 목록을_모두_받은_뒤에만_기준일을_오늘로_옮긴다() {
        when(kopisClient.configured()).thenReturn(true);
        when(kopisClient.fetchConcerts(anyString(), any(), any(), anyInt(), any()))
                .thenReturn(new KopisListPage(List.of(), 0));
        when(writer.cursorDate(any())).thenReturn(Optional.of(LocalDate.of(2026, 12, 1)));

        service(0).sync();

        // 기준일 하루 전부터 수정된 공연을 다시 확인
        verify(kopisClient, times(9)).fetchConcerts(eq("CCCD"), any(), any(), eq(1),
                eq(LocalDate.of(2026, 11, 30)));
        verify(writer).advanceCursor(ConcertSyncService.CURSOR_NAME, LocalDate.of(2026, 12, 2),
                LocalDate.of(2026, 12, 2).atStartOfDay().plusHours(9));
        verify(writer, never()).saveListings(any(), anyBoolean(), any());
    }

    private static KopisConcertDetail detail(String kopisId) {
        LocalDate date = LocalDate.of(2026, 12, 20);
        return new KopisConcertDetail(kopisId, new ConcertListing("공연", "대중음악", date, date, "시설", null, null,
                false), "FC1", new ConcertDetails(null, null, null, null, null, null, null, false, false, null,
                List.of()));
    }
}
