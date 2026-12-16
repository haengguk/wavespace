package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.services.catalog.WikidataQueryClient.KoreanArtist;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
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
