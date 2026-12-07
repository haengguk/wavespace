package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.ListenBrainzProperties;
import io.github.haengguk.wavespace.services.catalog.ListenBrainzClient.SimilarArtist;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ListenBrainzClientTests {

    private static final String USER_AGENT = "test-app/1.0 (https://example.invalid)";
    private static final String SELF = "b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d";
    private static final String A = "a74b1b7f-71a5-4011-9441-d0b5e4122711";
    private static final String B = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3";

    private MockRestServiceServer server;
    private ListenBrainzClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new ListenBrainzClient(builder, properties(USER_AGENT));
    }

    private static ListenBrainzProperties properties(String userAgent) {
        return new ListenBrainzProperties(userAgent, "algo_x", Duration.ofMillis(1100), Duration.ofSeconds(5), 2,
                Duration.ofSeconds(60), Duration.ofDays(30), Duration.ofDays(14), Duration.ofMinutes(10), 100);
    }

    @Test
    void 점수_순으로_돌려주고_자기_자신과_형식이_틀린_값과_중복은_뺀다() {
        String body = """
                [
                  {"artist_mbid":"%s","name":"Muse","score":120,"reference_mbid":"%s"},
                  {"artist_mbid":"%s","name":"Radiohead","score":50},
                  {"artist_mbid":"%s","name":"Coldplay","score":300},
                  {"artist_mbid":"not-a-mbid","name":"Broken","score":999},
                  {"artist_mbid":"%s","name":"  ","score":10},
                  {"artist_mbid":"%s","name":"Muse again","score":5}
                ]
                """.formatted(A, SELF, SELF, B, A.toUpperCase(), A);
        server.expect(once(), requestTo(startsWith(ListenBrainzClient.SIMILAR_ARTISTS_API)))
                .andExpect(queryParam("artist_mbids", SELF))
                .andExpect(queryParam("algorithm", "algo_x"))
                .andExpect(header("User-Agent", USER_AGENT))
                .andExpect(header("Accept", MediaType.APPLICATION_JSON_VALUE))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThat(client.findSimilarArtists(SELF)).containsExactly(
                new SimilarArtist(B, "Coldplay", 300),
                new SimilarArtist(A, "Muse", 120));
        server.verify();
    }

    @Test
    void 모르는_MBID는_빈_목록이고_호출_제한은_그대로_전달한다() {
        server.expect(once(), requestTo(startsWith(ListenBrainzClient.SIMILAR_ARTISTS_API)))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(startsWith(ListenBrainzClient.SIMILAR_ARTISTS_API)))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));
        server.expect(once(), requestTo(startsWith(ListenBrainzClient.SIMILAR_ARTISTS_API)))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));

        assertThat(client.findSimilarArtists(SELF)).isEmpty();
        assertThat(client.findSimilarArtists(SELF)).isEmpty();
        assertThatThrownBy(() -> client.findSimilarArtists(SELF))
                .isInstanceOf(RestClientResponseException.class);
    }

    @Test
    void User_Agent가_없으면_수집하지_않는다() {
        ListenBrainzClient unconfigured = new ListenBrainzClient(RestClient.builder(), properties(" "));

        assertThat(unconfigured.configured()).isFalse();
        assertThat(client.configured()).isTrue();
    }
}
