package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Concert;
import io.github.haengguk.wavespace.models.ConcertDetails;
import io.github.haengguk.wavespace.models.ConcertListing;
import io.github.haengguk.wavespace.models.ConcertTicketLink;
import io.github.haengguk.wavespace.repositories.ConcertRepository;
import io.github.haengguk.wavespace.repositories.ExternalSyncCursorRepository;
import io.github.haengguk.wavespace.services.concert.ConcertSyncService.SyncResult;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.HttpServerErrorException;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.ArgumentMatchers.notNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@PostgreSqlIntegrationTest
class ConcertSyncIntegrationTests {

    private static final KopisListPage EMPTY = new KopisListPage(List.of(), 0);
    private static final String GENRE = "CCCD";

    @MockitoBean
    private KopisClient kopisClient;

    @Autowired
    private ConcertSyncService syncService;
    @Autowired
    private ConcertRepository concertRepository;
    @Autowired
    private ExternalSyncCursorRepository cursorRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;

    private LocalDate today;

    @BeforeEach
    void setUp() {
        reset(kopisClient);
        when(kopisClient.configured()).thenReturn(true);
        when(kopisClient.fetchConcerts(anyString(), any(), any(), anyInt(), any())).thenReturn(EMPTY);
        jdbcTemplate.update("delete from concert_artists");
        jdbcTemplate.update("delete from concert_ticket_links");
        jdbcTemplate.update("delete from concerts");
        jdbcTemplate.update("delete from concert_venues");
        jdbcTemplate.update("delete from external_sync_cursors");
        today = LocalDate.now(clock);
    }

    @Test
    void 새_공연은_목록으로_저장하고_상세와_시설을_받은_뒤_기준일을_남긴다() {
        // 오픈런처럼 모든 기간 창에 같은 공연이 나와도 한 번만 저장
        when(kopisClient.fetchConcerts(eq(GENRE), any(), any(), eq(1), isNull()))
                .thenReturn(page(summary("PF100", "실리카겔 단독 공연")));
        when(kopisClient.fetchConcert("PF100")).thenReturn(Optional.of(detail("PF100", "실리카겔 단독 공연", "FC100")));
        when(kopisClient.fetchVenue("FC100")).thenReturn(Optional.of(venue("FC100")));

        SyncResult result = syncService.sync();

        assertThat(result.listed()).isTrue();
        assertThat(result.created()).isEqualTo(1);
        assertThat(result.detailed()).isEqualTo(1);
        assertThat(result.venues()).isEqualTo(1);
        Concert concert = concertRepository.findByKopisId("PF100").orElseThrow();
        assertThat(concert.getVenueName()).isEqualTo("수상한창고 (소극장)");
        assertThat(concert.getCastText()).isEqualTo("실리카겔, 장기하");
        assertThat(concert.getPriceText()).isEqualTo("전석 55,000원");
        assertThat(concert.getDetailFetchedAt()).isNotNull();
        assertThat(jdbcTemplate.queryForList(
                "select name, url from concert_ticket_links where concert_id = ? order by position", concert.getId()))
                .containsExactly(Map.of("name", "멜론티켓", "url", "https://ticket.melon.com/x"));
        assertThat(jdbcTemplate.queryForMap("""
                select venue.kopis_facility_id, venue.latitude from concerts concert
                join concert_venues venue on venue.id = concert.venue_id where concert.kopis_id = 'PF100'
                """))
                .containsEntry("kopis_facility_id", "FC100")
                .containsEntry("latitude", new BigDecimal("37.550925"));
        assertThat(cursorRepository.findById(ConcertSyncService.CURSOR_NAME))
                .hasValueSatisfying(cursor -> assertThat(cursor.getCursorDate()).isEqualTo(today));
        verify(kopisClient, times(1)).fetchVenue("FC100");
    }

    @Test
    void 페이지가_가득_차면_다음_페이지까지_받는다() {
        when(kopisClient.fetchConcerts(eq(GENRE), any(), any(), eq(1), isNull()))
                .thenReturn(new KopisListPage(List.of(summary("PF201", "첫 페이지")), KopisClient.MAX_ROWS));
        when(kopisClient.fetchConcerts(eq(GENRE), any(), any(), eq(2), isNull()))
                .thenReturn(page(summary("PF202", "둘째 페이지")));

        syncService.sync();

        assertThat(concertRepository.findByKopisId("PF201")).isPresent();
        assertThat(concertRepository.findByKopisId("PF202")).isPresent();
        verify(kopisClient, never()).fetchConcerts(any(), any(), any(), eq(3), any());
    }

    @Test
    void 기준일이_있으면_수정된_공연만_상세를_다시_받는다() {
        when(kopisClient.fetchConcerts(eq(GENRE), any(), any(), eq(1), isNull()))
                .thenReturn(page(summary("PF300", "공연")));
        when(kopisClient.fetchConcert("PF300")).thenReturn(Optional.of(detail("PF300", "공연", "FC300")));
        when(kopisClient.fetchVenue("FC300")).thenReturn(Optional.of(venue("FC300")));
        syncService.sync();

        // 상세의 "시설 (관)" 이름과 목록 시설명이 달라도 바뀐 것으로 보지 않음
        syncService.sync();
        verify(kopisClient, times(1)).fetchConcert("PF300");

        when(kopisClient.fetchConcerts(eq(GENRE), any(), any(), eq(1), eq(today.minusDays(1))))
                .thenReturn(page(summary("PF300", "공연")));
        syncService.sync();

        verify(kopisClient, times(2)).fetchConcert("PF300");
        // 시설은 재확인 주기 안이라 다시 받지 않음
        verify(kopisClient, times(1)).fetchVenue("FC300");
    }

    @Test
    void 목록_조회가_실패하면_기준일을_남기지_않고_상세도_받지_않는다() {
        when(kopisClient.fetchConcerts(eq(GENRE), any(), any(), eq(1), isNull()))
                .thenReturn(page(summary("PF400", "먼저 받은 공연")))
                .thenThrow(HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "unavailable",
                        new HttpHeaders(), new byte[0], null));

        SyncResult result = syncService.sync();

        assertThat(result.listed()).isFalse();
        assertThat(concertRepository.findByKopisId("PF400"))
                .hasValueSatisfying(concert -> assertThat(concert.getDetailFetchedAt()).isNull());
        assertThat(cursorRepository.findById(ConcertSyncService.CURSOR_NAME)).isEmpty();
        verify(kopisClient, never()).fetchConcert(anyString());
    }

    @Test
    void 상세가_비어_오면_내리고_목록에_다시_나오면_되살린다() {
        when(kopisClient.fetchConcerts(eq(GENRE), any(), any(), eq(1), isNull()))
                .thenReturn(page(summary("PF500", "사라진 공연")));
        when(kopisClient.fetchConcert("PF500")).thenReturn(Optional.empty());

        syncService.sync();

        Concert missing = concertRepository.findByKopisId("PF500").orElseThrow();
        assertThat(missing.getCatalogStatus()).isEqualTo(CatalogStatus.UNAVAILABLE);
        assertThat(missing.getDetailFetchedAt()).isNotNull();

        when(kopisClient.fetchConcert("PF500")).thenReturn(Optional.of(detail("PF500", "사라진 공연", null)));
        syncService.sync();

        Concert revived = concertRepository.findByKopisId("PF500").orElseThrow();
        assertThat(revived.getCatalogStatus()).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(revived.getCastText()).isEqualTo("실리카겔, 장기하");
    }

    @Test
    void 권리자_요청으로_내린_공연은_목록에_다시_나와도_바꾸지_않는다() {
        when(kopisClient.fetchConcerts(eq(GENRE), any(), any(), eq(1), isNull()))
                .thenReturn(page(summary("PF600", "원래 제목")));
        when(kopisClient.fetchConcert("PF600")).thenReturn(Optional.of(detail("PF600", "원래 제목", null)));
        syncService.sync();
        jdbcTemplate.update("update concerts set catalog_status = 'REMOVED' where kopis_id = 'PF600'");

        when(kopisClient.fetchConcerts(eq(GENRE), any(), any(), eq(1), notNull()))
                .thenReturn(page(summary("PF600", "바뀐 제목")));
        when(kopisClient.fetchConcerts(eq(GENRE), any(), any(), eq(1), isNull()))
                .thenReturn(page(summary("PF600", "바뀐 제목")));
        syncService.sync();

        Concert removed = concertRepository.findByKopisId("PF600").orElseThrow();
        assertThat(removed.getTitle()).isEqualTo("원래 제목");
        assertThat(removed.getCatalogStatus()).isEqualTo(CatalogStatus.REMOVED);
        verify(kopisClient, times(1)).fetchConcert("PF600");
    }

    private static KopisListPage page(KopisConcertSummary... summaries) {
        return new KopisListPage(List.of(summaries), summaries.length);
    }

    private KopisConcertSummary summary(String kopisId, String title) {
        return new KopisConcertSummary(kopisId, listing(title, "수상한창고"));
    }

    private KopisConcertDetail detail(String kopisId, String title, String facilityId) {
        return new KopisConcertDetail(kopisId, listing(title, "수상한창고 (소극장)"), facilityId,
                new ConcertDetails("실리카겔, 장기하", null, "2시간", "만 7세 이상", "전석 55,000원", "토요일(18:00)",
                        "주최 테스트", false, false, LocalDateTime.of(2026, 12, 1, 15, 0),
                        List.of(new ConcertTicketLink("멜론티켓", "https://ticket.melon.com/x"))));
    }

    private ConcertListing listing(String title, String venueName) {
        LocalDate date = today.plusDays(10);
        return new ConcertListing(title, "대중음악", date, date, venueName, "서울특별시",
                "https://kopis.or.kr/upload/poster.png", false);
    }

    private static KopisVenue venue(String facilityId) {
        return new KopisVenue(facilityId, "수상한창고", "서울특별시 마포구", new BigDecimal("37.550925"),
                new BigDecimal("126.921142"), "https://example.com/");
    }
}
