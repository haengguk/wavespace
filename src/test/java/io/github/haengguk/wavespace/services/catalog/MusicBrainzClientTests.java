package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.MusicBrainzProperties;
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

class MusicBrainzClientTests {

    private static final String USER_AGENT = "test-app/1.0 (https://example.invalid)";

    private MockRestServiceServer server;
    private MusicBrainzClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new MusicBrainzClient(builder, properties(USER_AGENT));
    }

    private MusicBrainzProperties properties(String userAgent) {
        return new MusicBrainzProperties(userAgent, Duration.ofMillis(1100), Duration.ofSeconds(5), 2,
                Duration.ofSeconds(60));
    }

    @Test
    void Apple_Music_아티스트_주소로_링크_관계를_묻고_User_Agent와_JSON_헤더를_보낸다() {
        String body = """
                {"id":"u1","resource":"https://music.apple.com/kr/artist/1880244805","relations":[
                  {"type":"streaming","target-type":"artist","artist":{"id":"d166e0c0-a3f8-4944-a236-dee286866945"}},
                  {"type":"purchase for download","target-type":"artist",
                   "artist":{"id":"d166e0c0-a3f8-4944-a236-dee286866945"}}
                ]}
                """;
        server.expect(once(), requestTo(startsWith(MusicBrainzClient.URL_LOOKUP_API)))
                .andExpect(queryParam("resource", "https%3A%2F%2Fmusic.apple.com%2Fkr%2Fartist%2F1880244805"))
                .andExpect(queryParam("inc", "artist-rels"))
                .andExpect(queryParam("fmt", "json"))
                .andExpect(header("User-Agent", USER_AGENT))
                .andExpect(header("Accept", MediaType.APPLICATION_JSON_VALUE))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThat(client.findArtistIdsByAppleMusicUrl("kr", 1880244805L))
                .containsExactly("d166e0c0-a3f8-4944-a236-dee286866945");
        server.verify();
    }

    @Test
    void 아티스트가_아닌_관계는_무시하고_서로_다른_아티스트는_모두_돌려준다() {
        String body = """
                {"relations":[
                  {"target-type":"release","release":{"id":"r1"}},
                  {"target-type":"artist","artist":{"id":"a1"}},
                  {"target-type":"artist","artist":{"id":"a2"}}
                ]}
                """;
        server.expect(once(), requestTo(startsWith(MusicBrainzClient.URL_LOOKUP_API)))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThat(client.findArtistIdsByAppleMusicUrl("us", 1L)).containsExactly("a1", "a2");
    }

    @Test
    void 등록되지_않은_주소의_404는_빈_목록이다() {
        server.expect(once(), requestTo(startsWith(MusicBrainzClient.URL_LOOKUP_API)))
                .andRespond(withStatus(HttpStatus.NOT_FOUND).body("{\"error\":\"Not Found\"}")
                        .contentType(MediaType.APPLICATION_JSON));

        assertThat(client.findArtistIdsByAppleMusicUrl("us", 1L)).isEmpty();
    }

    @Test
    void 호출_제한_응답은_재시도할_수_있게_그대로_던진다() {
        server.expect(once(), requestTo(startsWith(MusicBrainzClient.URL_LOOKUP_API)))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE).header("Retry-After", "3"));

        assertThatThrownBy(() -> client.findArtistIdsByAppleMusicUrl("us", 1L))
                .isInstanceOf(RestClientResponseException.class)
                .satisfies(e -> assertThat(ThrottledCaller.retryAfter((RestClientResponseException) e))
                        .hasValue(Duration.ofSeconds(3)));
    }

    @Test
    void User_Agent가_비어_있으면_설정되지_않은_것으로_본다() {
        assertThat(new MusicBrainzClient(RestClient.builder(), properties(" ")).configured()).isFalse();
        assertThat(client.configured()).isTrue();
    }

    @Test
    void 아티스트의_Apple_Music_링크에서_아티스트_ID만_읽는다() {
        String mbid = "d166e0c0-a3f8-4944-a236-dee286866945";
        String body = """
                {"id":"%s","relations":[
                  {"type":"streaming","url":{"resource":"https://music.apple.com/us/artist/some-name/1880244805"}},
                  {"type":"purchase for download","url":{"resource":"https://itunes.apple.com/kr/artist/id1880244805"}},
                  {"type":"streaming","url":{"resource":"https://music.apple.com/artist/42?l=ko"}},
                  {"type":"streaming","url":{"resource":"https://music.apple.com/us/album/x/123"}},
                  {"type":"official homepage","url":{"resource":"https://example.com/artist/77"}}
                ]}
                """.formatted(mbid);
        server.expect(once(), requestTo(startsWith(MusicBrainzClient.ARTIST_LOOKUP_API + mbid)))
                .andExpect(queryParam("inc", "url-rels"))
                .andExpect(queryParam("fmt", "json"))
                .andExpect(header("User-Agent", USER_AGENT))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(startsWith(MusicBrainzClient.ARTIST_LOOKUP_API)))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        assertThat(client.findAppleMusicArtistIds(mbid)).containsExactly(1880244805L, 42L);
        assertThat(client.findAppleMusicArtistIds(mbid)).isEmpty();
        server.verify();
    }
}
