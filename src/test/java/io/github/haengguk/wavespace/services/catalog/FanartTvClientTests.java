package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.FanartProperties;
import io.github.haengguk.wavespace.services.catalog.FanartTvClient.ArtistImages;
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
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.headerDoesNotExist;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class FanartTvClientTests {

    private static final String MBID = "f4a31f0a-51dd-4fa7-986d-3095c40c5ed9";
    private static final String ENDPOINT = "https://webservice.fanart.tv/v3/music/" + MBID;
    private static final String ASSET = "https://assets.fanart.tv/fanart/music/" + MBID;

    private MockRestServiceServer server;
    private FanartTvClient client;

    @BeforeEach
    void setUp() {
        client = clientWith("project-key", "");
    }

    private FanartTvClient clientWith(String apiKey, String clientKey) {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        return new FanartTvClient(builder, new FanartProperties(apiKey, clientKey, Duration.ofMillis(500),
                Duration.ofSeconds(5), 2, Duration.ofSeconds(30), Duration.ofDays(30), Duration.ofDays(14)));
    }

    @Test
    void 키는_주소가_아닌_헤더로_보내고_종류마다_좋아요가_가장_많은_한_장을_고른다() {
        String body = """
                {"name":"Evanescence","mbid_id":"%s",
                 "artistthumb":[
                   {"id":"1","url":"http://assets.fanart.tv/fanart/music/%s/artistthumb/a.jpg","likes":"2"},
                   {"id":"2","url":"https://assets.fanart.tv/fanart/music/%s/artistthumb/b.jpg","likes":"11"},
                   {"id":"3","url":"https://assets.fanart.tv/fanart/music/%s/artistthumb/c.jpg","likes":"x"}],
                 "artistbackground":[
                   {"id":"4","url":"http://assets.fanart.tv/fanart/music/%s/artistbackground/d.jpg","likes":"5"}]}
                """.formatted(MBID, MBID, MBID, MBID, MBID);
        server.expect(once(), requestTo(ENDPOINT))
                .andExpect(header("api-key", "project-key"))
                .andExpect(headerDoesNotExist("client-key"))
                .andExpect(header("Accept", MediaType.APPLICATION_JSON_VALUE))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        ArtistImages images = client.findArtistImages(MBID);

        assertThat(images.thumbUrl()).isEqualTo(ASSET + "/artistthumb/b.jpg");
        assertThat(images.backgroundUrl()).isEqualTo(ASSET + "/artistbackground/d.jpg");
        assertThat(client.configured()).isTrue();
        server.verify();
    }

    @Test
    void 지금_응답의_평평한_파일_주소도_받는다() {
        String body = """
                {"name":"Frank Ocean","mbid_id":"%s",
                 "artistthumb":[
                   {"id":"1","url":"https://assets.fanart.tv/fanart/ocean-frank-50314f3196dfd.jpg","likes":"4"},
                   {"id":"2","url":"https://assets.fanart.tv/fanart/ocean-frank-50048b372f747.jpg","likes":"3"}],
                 "artistbackground":[
                   {"id":"3","url":"https://assets.fanart.tv/fanart/ocean-frank-500b212fb343c.jpg","likes":"2"}]}
                """.formatted(MBID);
        server.expect(once(), requestTo(ENDPOINT)).andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        ArtistImages images = client.findArtistImages(MBID);

        assertThat(images.thumbUrl()).isEqualTo("https://assets.fanart.tv/fanart/ocean-frank-50314f3196dfd.jpg");
        assertThat(images.backgroundUrl()).isEqualTo("https://assets.fanart.tv/fanart/ocean-frank-500b212fb343c.jpg");
    }

    @Test
    void 개인_키가_있으면_함께_보낸다() {
        FanartTvClient withClientKey = clientWith("project-key", "personal-key");
        server.expect(once(), requestTo(ENDPOINT))
                .andExpect(header("client-key", "personal-key"))
                .andRespond(withSuccess("{}", MediaType.APPLICATION_JSON));

        assertThat(withClientKey.findArtistImages(MBID)).isEqualTo(ArtistImages.none());
        server.verify();
    }

    @Test
    void 등록된_이미지가_없으면_404와_오류_본문_모두_빈_결과다() {
        server.expect(once(), requestTo(ENDPOINT)).andRespond(withStatus(HttpStatus.NOT_FOUND));
        server.expect(once(), requestTo(ENDPOINT)).andRespond(withSuccess(
                "{\"status\":\"error\",\"error message\":\"Not found\"}", MediaType.APPLICATION_JSON));

        assertThat(client.findArtistImages(MBID)).isEqualTo(ArtistImages.none());
        assertThat(client.findArtistImages(MBID)).isEqualTo(ArtistImages.none());
    }

    @Test
    void 잘못된_키_같은_다른_오류는_예외로_던지고_메시지에_키를_담지_않는다() {
        server.expect(once(), requestTo(ENDPOINT)).andRespond(withSuccess(
                "{\"status\":\"error\",\"error message\":\"Invalid API key\"}", MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(ENDPOINT)).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));

        assertThatThrownBy(() -> client.findArtistImages(MBID))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageNotContaining("project-key");
        assertThatThrownBy(() -> client.findArtistImages(MBID)).isInstanceOf(RestClientResponseException.class);
    }

    @Test
    // 기대 요청이 없으므로 호출이 있으면 verify에서 실패
    void 형식이_다른_MBID는_부르지_않는다() {
        assertThat(client.findArtistImages("../../etc")).isEqualTo(ArtistImages.none());
        assertThat(client.findArtistImages(null)).isEqualTo(ArtistImages.none());
        server.verify();
    }

    @Test
    void 공식_CDN의_이미지_파일만_https로_고쳐_허용한다() {
        assertThat(FanartTvClient.safeAssetUrl("http://assets.fanart.tv/fanart/music/x/artistthumb/a.jpg"))
                .contains("https://assets.fanart.tv/fanart/music/x/artistthumb/a.jpg");
        assertThat(FanartTvClient.safeAssetUrl("https://images.fanart.tv/fanart/music/x/a.jpg"))
                .contains("https://images.fanart.tv/fanart/music/x/a.jpg");
        assertThat(FanartTvClient.safeAssetUrl("https://evil.example/fanart/music/x/a.jpg")).isEmpty();
        assertThat(FanartTvClient.safeAssetUrl("https://assets.fanart.tv.evil.example/fanart/music/a.jpg")).isEmpty();
        assertThat(FanartTvClient.safeAssetUrl("http://assets.fanart.tv/fanart/ocean-frank-50314f3196dfd.jpg"))
                .contains("https://assets.fanart.tv/fanart/ocean-frank-50314f3196dfd.jpg");
        assertThat(FanartTvClient.safeAssetUrl("https://assets.fanart.tv/other/x/a.jpg")).isEmpty();
        assertThat(FanartTvClient.safeAssetUrl("https://assets.fanart.tv/fanart/")).isEmpty();
        assertThat(FanartTvClient.safeAssetUrl("https://assets.fanart.tv/fanart/page.html")).isEmpty();
        assertThat(FanartTvClient.safeAssetUrl("https://assets.fanart.tv:8443/fanart/music/x/a.jpg")).isEmpty();
        assertThat(FanartTvClient.safeAssetUrl("https://user@assets.fanart.tv/fanart/music/x/a.jpg")).isEmpty();
        assertThat(FanartTvClient.safeAssetUrl("https://assets.fanart.tv/fanart/music/x/a.jpg?track=1")).isEmpty();
        assertThat(FanartTvClient.safeAssetUrl("https://assets.fanart.tv/fanart/music/../../a.jpg")).isEmpty();
        assertThat(FanartTvClient.safeAssetUrl("javascript:alert(1)")).isEmpty();
        assertThat(FanartTvClient.safeAssetUrl("")).isEmpty();
    }

    @Test
    void 키가_비어_있으면_설정되지_않은_것으로_본다() {
        assertThat(clientWith("", "").configured()).isFalse();
        assertThat(clientWith("  ", "").configured()).isFalse();
    }
}
