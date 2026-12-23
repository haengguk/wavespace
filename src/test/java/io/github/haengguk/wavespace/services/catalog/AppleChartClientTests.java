package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.ChartType;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.AppleChartClient.ChartFeed;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class AppleChartClientTests {

    private static final String FEED = """
            {"feed":{"country":"kr","updated":"Mon, 30 Nov 2026 07:04:20 +0000","results":[
              {"id":"6818511627","name":"체포하겠어","artistName":"아일릿","artistId":"1734551937","releaseDate":"2026-11-27",
               "artworkUrl100":"https://is1-ssl.mzstatic.com/a/100x100bb.jpg",
               "url":"https://music.apple.com/kr/album/x/6818511623?i=6818511627","genres":[{"genreId":"51"}]},
              {"id":"not-a-number","name":"잘못된 항목"},
              {"id":"222","name":"주소 검증","artworkUrl100":"http://insecure/img.jpg","url":"javascript:alert(1)"}
            ]}}
            """;

    private MockRestServiceServer server;
    private AppleChartClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new AppleChartClient(builder);
    }

    @Test
    void 국가_개수_종류로_피드_주소를_만든다() {
        server.expect(once(), requestTo("https://rss.marketingtools.apple.com/api/v2/kr/music/most-played/100/songs.json"))
                .andRespond(withSuccess(FEED, MediaType.APPLICATION_JSON));

        client.fetch("KR", ChartType.SONGS, 100);

        server.verify();
    }

    @Test
    void 앨범_차트는_albums_경로를_부른다() {
        server.expect(once(), requestTo("https://rss.marketingtools.apple.com/api/v2/us/music/most-played/50/albums.json"))
                .andRespond(withSuccess(FEED, MediaType.APPLICATION_JSON));

        client.fetch("US", ChartType.ALBUMS, 50);

        server.verify();
    }

    @Test
    void 응답의_ID와_갱신_시각을_해석하고_올바르지_않은_항목은_건너뛴다() {
        server.expect(once(), requestTo("https://rss.marketingtools.apple.com/api/v2/kr/music/most-played/10/songs.json"))
                .andRespond(withSuccess(FEED, MediaType.APPLICATION_JSON));

        ChartFeed feed = client.fetch("KR", ChartType.SONGS, 10);

        assertThat(feed.entries()).extracting(AppleChartClient.ChartFeedEntry::id).containsExactly(6818511627L, 222L);
        assertThat(feed.entries().get(0).name()).isEqualTo("체포하겠어");
        assertThat(feed.entries().get(0).artistName()).isEqualTo("아일릿");
        assertThat(feed.updated()).isEqualTo(java.time.ZonedDateTime
                .parse("2026-11-30T07:04:20Z").withZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime());
    }

    @Test
    void 아티스트_ID와_발매일을_해석하고_없으면_null로_둔다() {
        server.expect(once(), requestTo("https://rss.marketingtools.apple.com/api/v2/kr/music/most-played/10/albums.json"))
                .andRespond(withSuccess(FEED, MediaType.APPLICATION_JSON));

        List<AppleChartClient.ChartFeedEntry> entries = client.fetch("KR", ChartType.ALBUMS, 10).entries();

        assertThat(entries.get(0).artistId()).isEqualTo(1734551937L);
        assertThat(entries.get(0).releaseDate()).isEqualTo(LocalDate.of(2026, 11, 27));
        assertThat(entries.get(1).artistId()).isNull();
        assertThat(entries.get(1).releaseDate()).isNull();
    }

    @Test
    void https가_아닌_이미지와_링크는_버린다() {
        server.expect(once(), requestTo("https://rss.marketingtools.apple.com/api/v2/kr/music/most-played/10/songs.json"))
                .andRespond(withSuccess(FEED, MediaType.APPLICATION_JSON));

        List<AppleChartClient.ChartFeedEntry> entries = client.fetch("KR", ChartType.SONGS, 10).entries();

        assertThat(entries.get(0).artworkUrl()).startsWith("https://");
        assertThat(entries.get(1).artworkUrl()).isNull();
        assertThat(entries.get(1).url()).isNull();
    }

    @Test
    void 호출_제한_응답은_감싸지_않고_그대로_던진다() {
        server.expect(once(), requestTo("https://rss.marketingtools.apple.com/api/v2/kr/music/most-played/10/songs.json"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS).header("Retry-After", "7"));

        assertThatThrownBy(() -> client.fetch("KR", ChartType.SONGS, 10))
                .isInstanceOf(RestClientResponseException.class)
                .satisfies(e -> assertThat(ThrottledCaller.retryAfter((RestClientResponseException) e))
                        .hasValue(java.time.Duration.ofSeconds(7)));
    }

    @Test
    void 허용_범위를_벗어난_개수는_호출하지_않고_거절한다() {
        assertThatThrownBy(() -> client.fetch("KR", ChartType.SONGS, 0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> client.fetch("KR", ChartType.SONGS, 201)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void 여러_곡_조회는_ID를_쉼표로_묶고_국가를_붙인다() {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer itunes = MockRestServiceServer.bindTo(builder).build();
        ItunesClient itunesClient = new ItunesClient(builder);
        itunes.expect(once(), requestTo(org.hamcrest.Matchers.containsString("/lookup")))
                .andExpect(queryParam("id", "1,2,3"))
                .andExpect(queryParam("country", "KR"))
                .andRespond(withSuccess("{\"resultCount\":1,\"results\":[{\"trackId\":2}]}", MediaType.APPLICATION_JSON));

        assertThat(itunesClient.lookupMany(List.of(1L, 2L, 3L), "KR")).hasSize(1);

        itunes.verify();
        assertThatThrownBy(() -> itunesClient.lookupMany(java.util.stream.LongStream.rangeClosed(1, 201).boxed().toList(), "KR"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
