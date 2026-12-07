package io.github.haengguk.wavespace.services.setlist;

import io.github.haengguk.wavespace.config.SetlistFmProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

// 응답 예시는 2026-12-02 실제 setlist.fm 응답을 줄인 것
class SetlistFmClientTests {

    private static final String KEY = "test-setlist-key";
    private static final String MBID = "2c8b5bb2-6110-488d-bc15-abb08379d3c6";

    static final String SETLIST_JSON = """
            {
              "id": "6b7372f2", "versionId": "gb32fdba", "eventDate": "21-11-2026",
              "lastUpdated": "2026-11-23T04:01:37.616+0000",
              "artist": {"mbid": "2c8b5bb2-6110-488d-bc15-abb08379d3c6", "name": "Silica Gel",
                         "sortName": "Silica Gel", "disambiguation": "Korean band",
                         "url": "https://www.setlist.fm/setlists/silica-gel-5bfc9394.html"},
              "venue": {"id": "53d0dbf9", "name": "Spotify O-EAST",
                        "city": {"id": "1850147", "name": "Tokyo", "state": "Tokyo", "stateCode": "40",
                                 "coords": {"lat": 35.69, "long": 139.692},
                                 "country": {"code": "JP", "name": "Japan"}},
                        "url": "https://www.setlist.fm/venue/spotify-o-east-tokyo-japan-53d0dbf9.html"},
              "tour": {"name": "Syn.THE.Size: Ballad of You"},
              "sets": {"set": [
                {"song": [{"name": "Crybaby", "info": "with B.o.Y intro"}, {"name": "Desert Eagle"},
                          {"name": "Intro", "tape": true},
                          {"name": "Bye, Summer", "cover": {"mbid": "c1", "name": "IU"}}]},
                {"encore": 1, "song": [{"name": "NO PAIN", "with": {"mbid": "g1", "name": "Guest"}}]}
              ]},
              "info": "BIG VOID was played one more time",
              "url": "https://www.setlist.fm/setlist/silica-gel/2026/spotify-o-east-tokyo-japan-6b7372f2.html"
            }
            """;

    private MockRestServiceServer server;
    private SetlistFmClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new SetlistFmClient(builder, properties(KEY));
    }

    private static SetlistFmProperties properties(String key) {
        return new SetlistFmProperties(key, Duration.ZERO, 1000, Duration.ofMinutes(10));
    }

    @Test
    void 아티스트_세트리스트는_키와_JSON_헤더를_보내고_sets_set_구조를_읽는다() {
        String body = "{\"type\":\"setlists\",\"itemsPerPage\":20,\"page\":2,\"total\":135,\"setlist\":["
                + SETLIST_JSON + "]}";
        server.expect(once(), requestTo(SetlistFmClient.BASE_URL + "/artist/" + MBID + "/setlists?p=2"))
                .andExpect(header(SetlistFmClient.API_KEY_HEADER, KEY))
                .andExpect(header("Accept", MediaType.APPLICATION_JSON_VALUE))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        SetlistFmResponse.Page page = client.artistSetlists(MBID, 2);

        assertThat(page.total()).isEqualTo(135);
        assertThat(page.itemsPerPage()).isEqualTo(20);
        SetlistFmResponse.Setlist setlist = page.setlist().get(0);
        assertThat(setlist.eventDate()).isEqualTo("21-11-2026");
        assertThat(setlist.venue().city().country().code()).isEqualTo("JP");
        assertThat(setlist.songSets()).hasSize(2);
        assertThat(setlist.songCount()).isEqualTo(5);
        SetlistFmResponse.Song tape = setlist.songSets().get(0).songs().get(2);
        assertThat(tape.tape()).isTrue();
        assertThat(setlist.songSets().get(0).songs().get(3).cover().name()).isEqualTo("IU");
        assertThat(setlist.songSets().get(1).encore()).isEqualTo(1);
        assertThat(setlist.songSets().get(1).songs().get(0).guest().name()).isEqualTo("Guest");
        server.verify();
    }

    @Test
    void 세트리스트_검색은_날짜가_있으면_날짜로_없으면_연도로_찾는다() {
        server.expect(once(), requestTo(SetlistFmClient.BASE_URL + "/search/setlists?artistMbid=" + MBID
                        + "&p=1&countryCode=KR&date=21-11-2026"))
                .andExpect(header(SetlistFmClient.API_KEY_HEADER, KEY))
                .andRespond(withSuccess("{\"total\":1,\"page\":1,\"itemsPerPage\":20,\"setlist\":["
                        + SETLIST_JSON + "]}", MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(SetlistFmClient.BASE_URL + "/search/setlists?artistMbid=" + MBID
                        + "&p=1&year=2025"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND).body("{\"code\":404}")
                        .contentType(MediaType.APPLICATION_JSON));

        assertThat(client.searchSetlists(MBID, "KR", null, LocalDate.of(2026, 11, 21)).setlist())
                .hasSize(1);
        assertThat(client.searchSetlists(MBID, null, 2025, null).setlist()).isEmpty();
        server.verify();
    }

    @Test
    void 결과가_없거나_없는_페이지의_404는_빈_페이지다() {
        server.expect(once(), requestTo(SetlistFmClient.BASE_URL + "/artist/" + MBID + "/setlists?p=99"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND)
                        .body("{\"code\":404,\"status\":\"Not Found\",\"message\":\"page does not exist: 99\"}")
                        .contentType(MediaType.APPLICATION_JSON));

        SetlistFmResponse.Page page = client.artistSetlists(MBID, 99);

        assertThat(page.total()).isZero();
        assertThat(page.setlist()).isEmpty();
    }

    @Test
    void 없는_세트리스트는_빈_값이다() {
        server.expect(once(), requestTo(SetlistFmClient.BASE_URL + "/setlist/abcdef12"))
                .andRespond(withStatus(HttpStatus.NOT_FOUND).body("{\"code\":404}")
                        .contentType(MediaType.APPLICATION_JSON));

        assertThat(client.setlist("abcdef12")).isEmpty();
    }

    @Test
    void 세트_목록이_없는_세트리스트도_읽는다() {
        server.expect(once(), requestTo(SetlistFmClient.BASE_URL + "/setlist/6b7372f2"))
                .andRespond(withSuccess("{\"id\":\"6b7372f2\",\"eventDate\":\"16-09-2025\",\"sets\":{\"set\":[]}}",
                        MediaType.APPLICATION_JSON));

        SetlistFmResponse.Setlist setlist = client.setlist("6b7372f2").orElseThrow();

        assertThat(setlist.songCount()).isZero();
    }

    @Test
    void 호출_제한_응답은_그대로_던진다() {
        server.expect(once(), requestTo(SetlistFmClient.BASE_URL + "/setlist/6b7372f2"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));

        assertThatThrownBy(() -> client.setlist("6b7372f2")).isInstanceOf(HttpClientErrorException.class);
    }

    @Test
    void 키가_비어_있으면_설정되지_않은_것으로_본다() {
        assertThat(new SetlistFmClient(RestClient.builder(), properties("")).configured()).isFalse();
        assertThat(client.configured()).isTrue();
    }
}
