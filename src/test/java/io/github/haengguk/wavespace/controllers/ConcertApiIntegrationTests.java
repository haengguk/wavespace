package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.Concert;
import io.github.haengguk.wavespace.models.ConcertDetails;
import io.github.haengguk.wavespace.models.ConcertListing;
import io.github.haengguk.wavespace.models.ConcertTicketLink;
import io.github.haengguk.wavespace.models.ConcertVenue;
import io.github.haengguk.wavespace.repositories.ArtistAliasRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ConcertRepository;
import io.github.haengguk.wavespace.repositories.ConcertVenueRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.concert.ConcertQueryService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class ConcertApiIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 500);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ConcertRepository concertRepository;
    @Autowired
    private ConcertVenueRepository venueRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ArtistAliasRepository aliasRepository;
    @MockitoBean
    private ItunesClient itunesClient;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;

    private LocalDate today;

    @BeforeEach
    void setUp() {
        jdbcTemplate.update("delete from concert_artists");
        jdbcTemplate.update("delete from concert_ticket_links");
        jdbcTemplate.update("delete from concerts");
        jdbcTemplate.update("delete from concert_venues");
        reset(itunesClient);
        today = LocalDate.now(clock);
    }

    @Test
    void 목록은_상태별로_나누고_예정은_가까운_순_지난_공연은_최근_순이다() throws Exception {
        Concert later = concert("나중 공연", today.plusDays(10), today.plusDays(10));
        Concert sooner = concert("곧 공연", today.plusDays(3), today.plusDays(3));
        Concert ongoing = concert("공연 중", today.minusDays(1), today.plusDays(1));
        Concert recent = concert("지난 공연", today.minusDays(5), today.minusDays(5));
        Concert older = concert("더 지난 공연", today.minusDays(30), today.minusDays(30));
        concert("적재 범위 밖", today.minusDays(200), today.minusDays(200));
        Concert removed = concert("내린 공연", today.plusDays(1), today.plusDays(1));
        jdbcTemplate.update("update concerts set catalog_status = 'REMOVED' where id = ?", removed.getId());

        mockMvc.perform(get("/api/concerts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].kopisId").value(contains(sooner.getKopisId(), later.getKopisId())))
                .andExpect(jsonPath("$.items[0].status").value("UPCOMING"))
                .andExpect(jsonPath("$.totalElements").value(2));
        mockMvc.perform(get("/api/concerts").param("status", "ONGOING"))
                .andExpect(jsonPath("$.items[*].kopisId").value(contains(ongoing.getKopisId())));
        mockMvc.perform(get("/api/concerts").param("status", "PAST"))
                .andExpect(jsonPath("$.items[*].kopisId").value(contains(recent.getKopisId(), older.getKopisId())));
    }

    @Test
    void 지역과_기간과_검색어로_거른다() throws Exception {
        Concert busan = concert("부산 겨울 콘서트", today.plusDays(5), today.plusDays(5), "부산광역시", null);
        Concert seoulCast = concert("송년 음악회", today.plusDays(20), today.plusDays(21), "서울특별시",
                "실리카겔, 장기하");
        concert("100% 라이브", today.plusDays(40), today.plusDays(40), "서울특별시", null);

        mockMvc.perform(get("/api/concerts").param("area", "부산광역시"))
                .andExpect(jsonPath("$.items[*].kopisId").value(contains(busan.getKopisId())));
        mockMvc.perform(get("/api/concerts").param("q", "실리카"))
                .andExpect(jsonPath("$.items[*].kopisId").value(contains(seoulCast.getKopisId())));
        mockMvc.perform(get("/api/concerts").param("from", today.plusDays(21).toString())
                        .param("to", today.plusDays(30).toString()))
                .andExpect(jsonPath("$.items[*].kopisId").value(contains(seoulCast.getKopisId())));
        // 검색어의 %는 와일드카드가 아닌 글자
        mockMvc.perform(get("/api/concerts").param("q", "%"))
                .andExpect(jsonPath("$.items", hasSize(1)));
    }

    @Test
    void 내한_공연만_고르면_KOPIS_표시나_제목에_내한이_있는_공연만_나오고_다른_조건과_함께_걸린다() throws Exception {
        Concert flagged = concert("Nothing But Thieves in Seoul", today.plusDays(2), today.plusDays(2));
        jdbcTemplate.update("update concerts set foreign_tour = true where id = ?", flagged.getId());
        // 상세를 아직 못 받아 표시가 없는 공연은 제목으로 판단
        Concert named = concert("브루노 마스 내한공연", today.plusDays(4), today.plusDays(4), "경기도", null);
        Concert domestic = concert("국내한정 송년 콘서트", today.plusDays(6), today.plusDays(6));
        Concert pastTour = concert("지난 내한 공연", today.minusDays(3), today.minusDays(3));

        mockMvc.perform(get("/api/concerts").param("foreignTour", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].kopisId").value(contains(flagged.getKopisId(), named.getKopisId())))
                .andExpect(jsonPath("$.items[*].foreignTour").value(contains(true, true)))
                .andExpect(jsonPath("$.totalElements").value(2));
        mockMvc.perform(get("/api/concerts").param("foreignTour", "true").param("area", "경기도"))
                .andExpect(jsonPath("$.items[*].kopisId").value(contains(named.getKopisId())));
        mockMvc.perform(get("/api/concerts").param("foreignTour", "true").param("status", "PAST"))
                .andExpect(jsonPath("$.items[*].kopisId").value(contains(pastTour.getKopisId())));
        // 고르지 않으면 모두 나오고, 국내 공연에는 내한 표시가 붙지 않음
        mockMvc.perform(get("/api/concerts"))
                .andExpect(jsonPath("$.items[*].kopisId").value(contains(flagged.getKopisId(), named.getKopisId(),
                        domestic.getKopisId())))
                .andExpect(jsonPath("$.items[2].foreignTour").value(false));
    }

    @Test
    void 카드에는_확정된_아티스트만_붙이고_페이지를_나눈다() throws Exception {
        Artist confirmed = artist("실리카겔");
        Artist suggested = artist("후보 가수");
        Concert first = concert("첫 공연", today.plusDays(1), today.plusDays(1));
        Concert second = concert("둘째 공연", today.plusDays(2), today.plusDays(2));
        link(first, confirmed, "CONFIRMED");
        link(first, suggested, "SUGGESTED");

        mockMvc.perform(get("/api/concerts").param("size", "1"))
                .andExpect(jsonPath("$.items[0].kopisId").value(first.getKopisId()))
                .andExpect(jsonPath("$.items[0].artists", hasSize(1)))
                .andExpect(jsonPath("$.items[0].artists[0].itunesArtistId").value(confirmed.getItunesArtistId()))
                .andExpect(jsonPath("$.items[0].artists[0].name").value("실리카겔"))
                .andExpect(jsonPath("$.totalPages").value(2));
        mockMvc.perform(get("/api/concerts").param("size", "1").param("page", "1"))
                .andExpect(jsonPath("$.items[0].kopisId").value(second.getKopisId()))
                .andExpect(jsonPath("$.items[0].artists", hasSize(0)));
    }

    @Test
    void 상세는_시설과_예매처와_출처를_돌려준다() throws Exception {
        Artist artist = artist("실리카겔");
        Concert concert = concert("실리카겔 단독 공연", today.plusDays(7), today.plusDays(7), "서울특별시",
                "실리카겔");
        link(concert, artist, "CONFIRMED");

        mockMvc.perform(get("/api/concerts/{id}", concert.getKopisId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("실리카겔 단독 공연"))
                .andExpect(jsonPath("$.status").value("UPCOMING"))
                .andExpect(jsonPath("$.venue.name").value("공연장 (소극장)"))
                .andExpect(jsonPath("$.venue.address").value("서울특별시 마포구"))
                .andExpect(jsonPath("$.venue.latitude").value(37.550925))
                .andExpect(jsonPath("$.priceText").value("전석 55,000원"))
                .andExpect(jsonPath("$.ticketLinks[0].name").value("멜론티켓"))
                .andExpect(jsonPath("$.ticketLinks[0].url").value("https://ticket.melon.com/x"))
                .andExpect(jsonPath("$.artists[0].name").value("실리카겔"))
                .andExpect(jsonPath("$.detailFetchedAt").isNotEmpty())
                .andExpect(jsonPath("$.attribution").value(ConcertQueryService.ATTRIBUTION));
    }

    @Test
    void 없거나_내린_공연은_404이고_형식이_틀린_ID는_400이다() throws Exception {
        Concert removed = concert("내린 공연", today.plusDays(1), today.plusDays(1));
        jdbcTemplate.update("update concerts set catalog_status = 'UNAVAILABLE' where id = ?", removed.getId());

        mockMvc.perform(get("/api/concerts/{id}", removed.getKopisId())).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/concerts/{id}", "PF999999999")).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/concerts/{id}", "abc")).andExpect(status().isBadRequest());
    }

    @Test
    void 잘못된_상태와_기간과_긴_검색어는_400이다() throws Exception {
        mockMvc.perform(get("/api/concerts").param("status", "SOON")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/concerts").param("from", "2026-12-10").param("to", "2026-12-01"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/concerts").param("q", "가".repeat(51))).andExpect(status().isBadRequest());
    }

    @Test
    void 아티스트_공연은_확정_연결만_기본은_예정과_공연_중이다() throws Exception {
        Artist artist = artist("이무진");
        Concert upcoming = concert("이무진 전국투어", today.plusDays(10), today.plusDays(10));
        Concert ongoing = concert("이무진 장기 공연", today.minusDays(3), today.plusDays(3));
        Concert past = concert("이무진 지난 공연", today.minusDays(10), today.minusDays(10));
        Concert suggested = concert("이무진의 겨울", today.plusDays(5), today.plusDays(5));
        link(upcoming, artist, "CONFIRMED");
        link(ongoing, artist, "CONFIRMED");
        link(past, artist, "CONFIRMED");
        link(suggested, artist, "SUGGESTED");

        mockMvc.perform(get("/api/artists/{name}/concerts", "이무진")
                        .param("artistId", String.valueOf(artist.getItunesArtistId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].kopisId").value(contains(ongoing.getKopisId(), upcoming.getKopisId())));
        mockMvc.perform(get("/api/artists/{name}/concerts", "이무진")
                        .param("artistId", String.valueOf(artist.getItunesArtistId())).param("status", "PAST"))
                .andExpect(jsonPath("$[*].kopisId").value(contains(past.getKopisId())));
        mockMvc.perform(get("/api/artists/{name}/concerts", "없는 가수"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void 등록되지_않은_아티스트는_처음_조회할_때_iTunes로_확인해_등록하고_공연을_연결한다() throws Exception {
        long itunesArtistId = IDS.incrementAndGet();
        when(itunesClient.searchAlbums("LE SSERAFIM")).thenReturn(List.of(
                album(itunesArtistId, "LE SSERAFIM"),
                album(itunesArtistId, "LE SSERAFIM"),
                album(itunesArtistId, "LE SSERAFIM & 협업 가수"),
                album(IDS.incrementAndGet(), "다른 가수")));
        Concert tour = concert("LE SSERAFIM TOUR: PUREFLOW", today.plusDays(10), today.plusDays(11));

        mockMvc.perform(get("/api/artists/{name}/concerts", "LE SSERAFIM")
                        .param("artistId", String.valueOf(itunesArtistId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].kopisId").value(contains(tour.getKopisId())));

        Artist registered = artistRepository.findByItunesArtistId(itunesArtistId).orElseThrow();
        assertThat(registered.getName()).isEqualTo("LE SSERAFIM");
        assertThat(aliasRepository.findByArtistId(registered.getId())).hasSize(1);
        reset(itunesClient);
        mockMvc.perform(get("/api/artists/{name}/concerts", "LE SSERAFIM")
                        .param("artistId", String.valueOf(itunesArtistId)))
                .andExpect(jsonPath("$[*].kopisId").value(contains(tour.getKopisId())));
        verify(itunesClient, never()).searchAlbums(anyString());
    }

    @Test
    void iTunes가_확인해_주지_않는_아티스트는_등록하지_않는다() throws Exception {
        long itunesArtistId = IDS.incrementAndGet();
        when(itunesClient.searchAlbums("콘서트")).thenReturn(List.of(album(IDS.incrementAndGet(), "콘서트")));
        concert("크리스마스 콘서트", today.plusDays(10), today.plusDays(10));

        mockMvc.perform(get("/api/artists/{name}/concerts", "콘서트")
                        .param("artistId", String.valueOf(itunesArtistId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));

        assertThat(artistRepository.findByItunesArtistId(itunesArtistId)).isEmpty();
    }

    @Test
    void 공연_경로는_조회만_공개다() throws Exception {
        mockMvc.perform(post("/api/concerts")).andExpect(status().isUnauthorized());
    }

    private Concert concert(String title, LocalDate start, LocalDate end) {
        return concert(title, start, end, "서울특별시", null);
    }

    private Concert concert(String title, LocalDate start, LocalDate end, String area, String cast) {
        LocalDateTime now = LocalDateTime.now(clock);
        String facilityId = "FC" + IDS.incrementAndGet() % 1_000_000_000L;
        ConcertVenue venue = new ConcertVenue(facilityId, "공연장", now);
        venue.update("공연장", "서울특별시 마포구", new BigDecimal("37.550925"), new BigDecimal("126.921142"), null, now);
        venue = venueRepository.saveAndFlush(venue);
        ConcertListing listing = new ConcertListing(title, "대중음악", start, end, "공연장 (소극장)", area,
                "https://kopis.or.kr/upload/poster.png", false);
        Concert concert = new Concert("PF" + IDS.incrementAndGet() % 1_000_000_000L, listing, now);
        concert.applyDetail(listing, venue, new ConcertDetails(cast, null, "2시간", "전체 관람가", "전석 55,000원",
                "토요일(18:00)", null, false, false, null,
                List.of(new ConcertTicketLink("멜론티켓", "https://ticket.melon.com/x"))), now);
        return concertRepository.saveAndFlush(concert);
    }

    private ItunesResultDto album(long itunesArtistId, String artistName) {
        ItunesResultDto album = new ItunesResultDto();
        album.setArtistId(itunesArtistId);
        album.setArtistName(artistName);
        album.setCollectionId(IDS.incrementAndGet());
        return album;
    }

    private Artist artist(String name) {
        return artistRepository.saveAndFlush(new Artist(IDS.incrementAndGet(), name));
    }

    private void link(Concert concert, Artist artist, String status) {
        jdbcTemplate.update("""
                insert into concert_artists (concert_id, artist_id, status, match_source, created_at, updated_at)
                values (?, ?, ?, 'TITLE', now(), now())
                """, concert.getId(), artist.getId(), status);
    }
}
