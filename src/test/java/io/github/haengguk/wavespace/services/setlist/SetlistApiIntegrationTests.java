package io.github.haengguk.wavespace.services.setlist;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.dto.ArtistSongResponseDto;
import io.github.haengguk.wavespace.exceptions.BusinessException;
import io.github.haengguk.wavespace.exceptions.ErrorCode;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.Concert;
import io.github.haengguk.wavespace.models.ConcertListing;
import io.github.haengguk.wavespace.models.MbidSource;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ConcertRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.ArtistSongService;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class SetlistApiIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 700);

    @MockitoBean
    private SetlistFmClient setlistFmClient;
    @MockitoBean
    private ArtistSongService artistSongService;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private ConcertRepository concertRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;

    @BeforeEach
    void setUp() {
        reset(setlistFmClient, artistSongService);
        when(setlistFmClient.configured()).thenReturn(true);
        when(artistSongService.getAllSongs(any())).thenReturn(List.of());
    }

    @Test
    void MBID를_모르는_아티스트는_setlist_fm을_부르지_않는다() throws Exception {
        Artist artist = savedArtist(null);

        perform(get("/api/artists/{name}/setlists", artist.getName()).param("artistId",
                String.valueOf(artist.getItunesArtistId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.linked").value(false))
                .andExpect(jsonPath("$.setlists").isEmpty());
        verify(setlistFmClient, never()).artistSetlists(anyString(), anyInt());
    }

    @Test
    void 아티스트_세트리스트를_요약하고_같은_요청은_캐시로_응답한다() throws Exception {
        String mbid = UUID.randomUUID().toString();
        Artist artist = savedArtist(mbid);
        SetlistFmResponse.Setlist setlist = setlist(mbid, newSetlistId());
        when(setlistFmClient.artistSetlists(mbid, 1))
                .thenReturn(new SetlistFmResponse.Page(135, 1, 20, List.of(setlist)));

        for (int i = 0; i < 2; i++) {
            perform(get("/api/artists/{name}/setlists", artist.getName()).param("artistId",
                    String.valueOf(artist.getItunesArtistId())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.linked").value(true))
                    .andExpect(jsonPath("$.total").value(135))
                    .andExpect(jsonPath("$.totalPages").value(7))
                    .andExpect(jsonPath("$.artistUrl")
                            .value("https://www.setlist.fm/setlists/silica-gel-5bfc9394.html"))
                    .andExpect(jsonPath("$.setlists[0].eventDate").value("2026-11-21"))
                    .andExpect(jsonPath("$.setlists[0].venueName").value("Spotify O-EAST"))
                    .andExpect(jsonPath("$.setlists[0].countryCode").value("JP"))
                    .andExpect(jsonPath("$.setlists[0].tourName").value("Syn.THE.Size: Ballad of You"))
                    .andExpect(jsonPath("$.setlists[0].songCount").value(5))
                    .andExpect(jsonPath("$.setlists[0].url").value(setlist.url()));
        }
        verify(setlistFmClient, times(1)).artistSetlists(mbid, 1);
    }

    @Test
    void 세트리스트_상세는_원문_그대로_주고_같은_아티스트의_곡만_연결한다() throws Exception {
        String mbid = UUID.randomUUID().toString();
        Artist artist = savedArtist(mbid);
        long crybaby = saveSong(artist, "Crybaby");
        long desertEagle = saveSong(artist, "Desert Eagle (Live)");
        saveSong(artist, "Bye, Summer");
        String setlistId = newSetlistId();
        when(setlistFmClient.setlist(setlistId)).thenReturn(Optional.of(setlist(mbid, setlistId)));

        perform(get("/api/setlists/{id}", setlistId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(setlistId))
                .andExpect(jsonPath("$.eventDate").value("2026-11-21"))
                .andExpect(jsonPath("$.artist.mbid").value(mbid))
                .andExpect(jsonPath("$.artist.itunesArtistId").value(artist.getItunesArtistId()))
                .andExpect(jsonPath("$.countryName").value("Japan"))
                .andExpect(jsonPath("$.info").value("BIG VOID was played one more time"))
                .andExpect(jsonPath("$.sets[0].songs[0].name").value("Crybaby"))
                .andExpect(jsonPath("$.sets[0].songs[0].info").value("with B.o.Y intro"))
                .andExpect(jsonPath("$.sets[0].songs[0].itunesTrackId").value(crybaby))
                .andExpect(jsonPath("$.sets[0].songs[1].itunesTrackId").value(desertEagle))
                // 녹음 재생과 커버곡은 같은 제목이 있어도 연결하지 않음
                .andExpect(jsonPath("$.sets[0].songs[2].tape").value(true))
                .andExpect(jsonPath("$.sets[0].songs[2].itunesTrackId").value(nullValue()))
                .andExpect(jsonPath("$.sets[0].songs[3].coverArtistName").value("IU"))
                .andExpect(jsonPath("$.sets[0].songs[3].itunesTrackId").value(nullValue()))
                .andExpect(jsonPath("$.sets[1].encore").value(1))
                .andExpect(jsonPath("$.sets[1].songs[0].withArtistName").value("Guest"));
    }

    @Test
    void 저장되지_않은_곡은_iTunes_곡_목록에서_찾아_미리듣기와_함께_연결하고_저장된_곡이_먼저다() throws Exception {
        String mbid = UUID.randomUUID().toString();
        Artist artist = savedArtist(mbid);
        long crybaby = saveSong(artist, "Crybaby");
        jdbcTemplate.update("update songs set average_rating = 4.5, review_count = 2 where itunes_track_id = ?",
                crybaby);
        // 같은 제목의 저장된 곡이 있는 Crybaby는 다른 판이 목록에 있어도 저장된 곡으로
        when(artistSongService.getAllSongs(artist.getItunesArtistId())).thenReturn(List.of(
                listed(crybaby, "Crybaby"), listed(900L, "Crybaby"), listed(901L, "NO PAIN (Remastered)"),
                listed(902L, "No Pain"), listed(903L, "Bye, Summer")));
        String setlistId = newSetlistId();
        when(setlistFmClient.setlist(setlistId)).thenReturn(Optional.of(setlist(mbid, setlistId)));

        perform(get("/api/setlists/{id}", setlistId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sets[0].songs[0].itunesTrackId").value(crybaby))
                .andExpect(jsonPath("$.sets[0].songs[0].previewUrl").value(previewUrl(crybaby)))
                .andExpect(jsonPath("$.sets[0].songs[0].averageRating").value(4.5))
                .andExpect(jsonPath("$.sets[0].songs[0].reviewCount").value(2))
                // 어디에도 없는 곡과 커버곡은 그대로 비어 있음
                .andExpect(jsonPath("$.sets[0].songs[1].itunesTrackId").value(nullValue()))
                .andExpect(jsonPath("$.sets[0].songs[1].previewUrl").value(nullValue()))
                .andExpect(jsonPath("$.sets[0].songs[3].itunesTrackId").value(nullValue()))
                // 판본 꼬리가 붙은 곡보다 제목이 정확히 같은 곡
                .andExpect(jsonPath("$.sets[1].songs[0].itunesTrackId").value(902))
                .andExpect(jsonPath("$.sets[1].songs[0].previewUrl").value(previewUrl(902L)))
                .andExpect(jsonPath("$.sets[1].songs[0].reviewCount").value(0));
    }

    @Test
    void iTunes가_실패해도_저장된_곡은_연결해_세트리스트를_보여_준다() throws Exception {
        String mbid = UUID.randomUUID().toString();
        Artist artist = savedArtist(mbid);
        long crybaby = saveSong(artist, "Crybaby");
        when(artistSongService.getAllSongs(artist.getItunesArtistId()))
                .thenThrow(new BusinessException(ErrorCode.EXTERNAL_API_UNAVAILABLE, "iTunes 조회 실패"));
        String setlistId = newSetlistId();
        when(setlistFmClient.setlist(setlistId)).thenReturn(Optional.of(setlist(mbid, setlistId)));

        perform(get("/api/setlists/{id}", setlistId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sets[0].songs[0].itunesTrackId").value(crybaby))
                .andExpect(jsonPath("$.sets[0].songs[0].previewUrl").value(nullValue()))
                .andExpect(jsonPath("$.sets[0].songs[1].itunesTrackId").value(nullValue()));
    }

    @Test
    void 하루_공연은_그날_세트리스트를_날짜로_찾는다() throws Exception {
        String mbid = UUID.randomUUID().toString();
        Artist artist = savedArtist(mbid);
        LocalDate day = LocalDate.now(clock).minusDays(10);
        Concert concert = concert(day, day, "서울특별시");
        link(concert, artist);
        when(setlistFmClient.searchSetlists(mbid, "KR", null, day)).thenReturn(new SetlistFmResponse.Page(2, 1, 20,
                List.of(setlist(mbid, newSetlistId(), day), setlist(mbid, newSetlistId(), day.minusDays(1)))));

        perform(get("/api/concerts/{id}/setlists", concert.getKopisId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.setlists", hasSize(1)))
                .andExpect(jsonPath("$.setlists[0].artist.itunesArtistId").value(artist.getItunesArtistId()))
                .andExpect(jsonPath("$.setlists[0].artistUrl")
                        .value("https://www.setlist.fm/setlists/silica-gel-5bfc9394.html"))
                .andExpect(jsonPath("$.setlists[0].setlist.eventDate").value(day.toString()));
    }

    @Test
    void 여러_날_공연과_국외_공연은_연도로_찾고_국가_조건을_뺀다() throws Exception {
        String mbid = UUID.randomUUID().toString();
        Artist artist = savedArtist(mbid);
        LocalDate end = LocalDate.now(clock).minusDays(1);
        LocalDate start = end.minusDays(2);
        Concert concert = concert(start, end, "해외");
        link(concert, artist);
        when(setlistFmClient.searchSetlists(eq(mbid), isNull(), anyInt(), isNull())).thenReturn(
                new SetlistFmResponse.Page(1, 1, 20, List.of(setlist(mbid, newSetlistId(), start.plusDays(1)))));

        perform(get("/api/concerts/{id}/setlists", concert.getKopisId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.setlists[0].setlist.eventDate").value(start.plusDays(1).toString()));
    }

    @Test
    void 예정_공연이나_MBID가_없는_아티스트는_setlist_fm을_부르지_않는다() throws Exception {
        Artist withMbid = savedArtist(UUID.randomUUID().toString());
        LocalDate future = LocalDate.now(clock).plusDays(5);
        Concert upcoming = concert(future, future, "서울특별시");
        link(upcoming, withMbid);
        LocalDate past = LocalDate.now(clock).minusDays(5);
        Concert pastWithoutMbid = concert(past, past, "서울특별시");
        link(pastWithoutMbid, savedArtist(null));

        perform(get("/api/concerts/{id}/setlists", upcoming.getKopisId()))
                .andExpect(jsonPath("$.setlists").isEmpty());
        perform(get("/api/concerts/{id}/setlists", pastWithoutMbid.getKopisId()))
                .andExpect(jsonPath("$.setlists").isEmpty());
        perform(get("/api/concerts/{id}/setlists", "PF999999998")).andExpect(status().isNotFound());
        perform(get("/api/concerts/{id}/setlists", "bad")).andExpect(status().isBadRequest());
        verify(setlistFmClient, never()).searchSetlists(anyString(), any(), any(), any());
    }

    @Test
    void 형식이_틀린_세트리스트_ID는_호출_없이_400이다() throws Exception {
        perform(get("/api/setlists/{id}", "NOT-HEX"))
                .andExpect(status().isBadRequest());
        verify(setlistFmClient, never()).setlist(anyString());
    }

    @Test
    void 없는_세트리스트는_404다() throws Exception {
        String setlistId = newSetlistId();
        when(setlistFmClient.setlist(setlistId)).thenReturn(Optional.empty());

        perform(get("/api/setlists/{id}", setlistId))
                .andExpect(status().isNotFound());
    }

    @Test
    void 키가_없으면_세트리스트_기능을_끈다() throws Exception {
        when(setlistFmClient.configured()).thenReturn(false);
        Artist artist = savedArtist(UUID.randomUUID().toString());

        perform(get("/api/artists/{name}/setlists", artist.getName()).param("artistId",
                String.valueOf(artist.getItunesArtistId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(false));
        perform(get("/api/setlists/{id}", newSetlistId()))
                .andExpect(status().isNotFound());
        verify(setlistFmClient, never()).artistSetlists(anyString(), anyInt());
        verify(setlistFmClient, never()).setlist(anyString());
    }

    @Test
    void 같은_IP의_분당_한도를_넘으면_429다() throws Exception {
        Artist artist = savedArtist(null);
        String ip = "198.51.100." + IDS.incrementAndGet() % 200;

        for (int i = 0; i < 30; i++) {
            mockMvc.perform(get("/api/artists/{name}/setlists", artist.getName())
                            .param("artistId", String.valueOf(artist.getItunesArtistId()))
                            .header(AuthTestClient.IP_HEADER, ip))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(get("/api/artists/{name}/setlists", artist.getName())
                        .param("artistId", String.valueOf(artist.getItunesArtistId()))
                        .header(AuthTestClient.IP_HEADER, ip))
                .andExpect(status().isTooManyRequests());
    }

    // 다른 테스트의 횟수 제한과 섞이지 않도록 요청마다 다른 IP
    private ResultActions perform(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.header(AuthTestClient.IP_HEADER, "203.0.113." + IDS.incrementAndGet() % 250));
    }

    private SetlistFmResponse.Setlist setlist(String mbid, String setlistId) throws Exception {
        return setlist(mbid, setlistId, LocalDate.of(2026, 11, 21));
    }

    private SetlistFmResponse.Setlist setlist(String mbid, String setlistId, LocalDate eventDate) throws Exception {
        String json = SetlistFmClientTests.SETLIST_JSON
                .replace("2c8b5bb2-6110-488d-bc15-abb08379d3c6", mbid)
                .replace("6b7372f2", setlistId)
                .replace("21-11-2026", DateTimeFormatter.ofPattern("dd-MM-yyyy").format(eventDate));
        return objectMapper.readValue(json, SetlistFmResponse.Setlist.class);
    }

    private Concert concert(LocalDate start, LocalDate end, String area) {
        ConcertListing listing = new ConcertListing("공연", "대중음악", start, end, "공연장", area, null, false);
        return concertRepository.saveAndFlush(new Concert("PF" + IDS.incrementAndGet() % 1_000_000_000L, listing,
                LocalDateTime.now(clock)));
    }

    private void link(Concert concert, Artist artist) {
        jdbcTemplate.update("""
                insert into concert_artists (concert_id, artist_id, status, match_source, created_at, updated_at)
                values (?, ?, 'CONFIRMED', 'TITLE', now(), now())
                """, concert.getId(), artist.getId());
    }

    private Artist savedArtist(String mbid) {
        long itunesArtistId = IDS.incrementAndGet();
        Artist artist = new Artist(itunesArtistId, "세트리스트 가수 " + itunesArtistId);
        artist.recordMusicbrainzId(mbid, mbid == null ? null : MbidSource.WIKIDATA, LocalDateTime.now());
        return artistRepository.saveAndFlush(artist);
    }

    private long saveSong(Artist artist, String title) {
        Song song = new Song();
        long trackId = IDS.incrementAndGet();
        song.setItunesTrackId(trackId);
        song.setTitle(title);
        song.setArtist(artist.getName());
        song.setGenre("Rock");
        song.setItunesArtistId(artist.getItunesArtistId());
        songRepository.saveAndFlush(song);
        return trackId;
    }

    private static ArtistSongResponseDto listed(long trackId, String title) {
        return new ArtistSongResponseDto(null, trackId, title, "세트리스트 가수", "앨범", null, null, "Rock", 2026,
                200_000, previewUrl(trackId), 0.0, 0);
    }

    private static String previewUrl(long trackId) {
        return "https://audio.example.test/" + trackId + ".m4a";
    }

    private static String newSetlistId() {
        return String.format("%08x", IDS.incrementAndGet() & 0xffffffffL);
    }
}
