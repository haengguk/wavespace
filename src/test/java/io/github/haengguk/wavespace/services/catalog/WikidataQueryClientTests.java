package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.AppleArtist;
import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.KoreanArtist;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class WikidataQueryClientTests {

    private static final String USER_AGENT = "test-app/1.0 (https://example.invalid)";
    private static final MediaType SPARQL_JSON = MediaType.valueOf("application/sparql-results+json;charset=utf-8");

    private MockRestServiceServer server;
    private WikidataQueryClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new WikidataQueryClient(builder, USER_AGENT);
    }

    // 2026-12-16 실제 응답에서 확인한 형태. 숫자가 아닌 Apple ID와 한 아티스트에 여러 MBID가 섞여 옴
    @Test
    void 한국_아티스트의_Apple_ID와_이름_MBID를_읽고_쓸_수_없는_값은_버린다() {
        server.expect(once(), requestTo(startsWith(WikidataQueryClient.QUERY_API)))
                .andExpect(queryParam("query", containsString("wdt%3AP2850")))
                .andExpect(header("User-Agent", USER_AGENT))
                .andRespond(withSuccess("""
                        {"head":{"vars":["apple","mbid","ko","en"]},"results":{"bindings":[
                          {"apple":{"value":"583243072"},"mbid":{"value":"0120A497-1779-4a8b-9a05-f08f88ecf3a7"},
                           "ko":{"value":"소유"},"en":{"value":"Soyou"}},
                          {"apple":{"value":"1853006"},"mbid":{"value":"cad26bbf-198c-49fe-b5e0-f2cbe7740582"},
                           "en":{"value":"Two Ids"}},
                          {"apple":{"value":"1853006"},"mbid":{"value":"440cb8ef-cee3-4711-8408-b1bd6e93f390"},
                           "en":{"value":"Two Ids"}},
                          {"apple":{"value":"Cho A"},"ko":{"value":"초아"}},
                          {"apple":{"value":"913944"}}
                        ]}}
                        """, SPARQL_JSON));

        assertThat(client.findKoreanArtists()).containsExactly(
                new KoreanArtist(583243072L, "소유", "0120a497-1779-4a8b-9a05-f08f88ecf3a7"),
                new KoreanArtist(1853006L, "Two Ids", null),
                new KoreanArtist(913944L, "913944", null));
        server.verify();
    }

    // 2026-12-23 실제 응답에서 확인한 형태. Aphex Twin은 Apple ID가 여러 줄로 옴
    @Test
    void MBID로_Apple_아티스트를_찾고_ID가_여럿이거나_쓸_수_없으면_뺀다() {
        String bts = "0d79fe8e-ba27-4859-bb8c-2f255f346853";
        String radiohead = "a74b1b7f-71a5-4011-9441-d0b5e4122711";
        String aphexTwin = "f22942a1-6f70-4f48-866e-238cb2308fbd";
        String wrongApple = "11111111-1111-4111-8111-111111111111";
        server.expect(once(), requestTo(WikidataQueryClient.QUERY_API))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("User-Agent", USER_AGENT))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_FORM_URLENCODED))
                .andExpect(content().string(containsString("%22" + bts + "%22+%22" + radiohead + "%22")))
                .andRespond(withSuccess("""
                        {"head":{"vars":["mbid","apple","korea"]},"results":{"bindings":[
                          {"mbid":{"value":"%1$s"},"apple":{"value":"883131348"},
                           "korea":{"value":"http://www.wikidata.org/entity/Q884"}},
                          {"mbid":{"value":"%2$s"},"apple":{"value":"657515"}},
                          {"mbid":{"value":"%3$s"},"apple":{"value":"39883194"}},
                          {"mbid":{"value":"%3$s"},"apple":{"value":"1207422640"}},
                          {"mbid":{"value":"%4$s"},"apple":{"value":"radiohead"}}
                        ]}}
                        """.formatted(bts, radiohead, aphexTwin, wrongApple), SPARQL_JSON));

        assertThat(client.findAppleArtists(List.of(bts, radiohead, aphexTwin, wrongApple))).isEqualTo(Map.of(
                bts, new AppleArtist(883131348L, true), radiohead, new AppleArtist(657515L, false)));
        server.verify();
    }

    @Test
    void MBID가_아닌_값은_질의에_넣지_않고_200개가_넘으면_묻지_않는다() {
        assertThat(client.findAppleArtists(List.of("\" } DROP", "mbid"))).isEmpty();
        assertThatThrownBy(() -> client.findAppleArtists(Collections.nCopies(201, "mbid")))
                .isInstanceOf(IllegalArgumentException.class);
        server.verify();
    }

    @Test
    void 응답_형식이_다르거나_호출이_제한되면_예외를_던진다() {
        server.expect(once(), requestTo(startsWith(WikidataQueryClient.QUERY_API)))
                .andRespond(withSuccess("{\"error\":\"timeout\"}", MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(startsWith(WikidataQueryClient.QUERY_API)))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));

        assertThatThrownBy(() -> client.findKoreanArtists()).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> client.findKoreanArtists()).isInstanceOf(RestClientResponseException.class);
    }
}
