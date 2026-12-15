package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.services.catalog.AppleGenreFeedClient.FeedArtist;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class AppleGenreFeedClientTests {

    private static final String URL = "https://itunes.apple.com/us/rss/topsongs/limit=100/genre=11/json";
    private static final MediaType JAVASCRIPT = MediaType.valueOf("text/javascript;charset=UTF-8");

    private MockRestServiceServer server;
    private AppleGenreFeedClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new AppleGenreFeedClient(builder);
    }

    @Test
    void 미국_스토어_장르_피드에서_순서대로_트랙_ID를_읽고_해석할_수_없는_항목은_건너뛴다() {
        server.expect(once(), requestTo(URL)).andRespond(withSuccess("""
                {"feed":{"author":{"name":{"label":"iTunes Store"}},"entry":[
                  {"im:name":{"label":"War"},"id":{"label":"https://music.apple.com/us/album/war/313742178?i=313742198",
                   "attributes":{"im:id":"313742198"}}},
                  {"im:name":{"label":"ID 없음"},"id":{"label":"https://music.apple.com/us/album/x/1"}},
                  {"im:name":{"label":"숫자 아님"},"id":{"attributes":{"im:id":"abc"}}},
                  {"im:name":{"label":"Take Five"},"id":{"attributes":{"im:id":"1440839009"}}}
                ]}}
                """, JAVASCRIPT));

        assertThat(client.fetchTopSongIds(11)).containsExactly(313742198L, 1440839009L);
        server.verify();
    }

    @Test
    void 항목이_하나면_배열이_아닌_객체로_와도_읽는다() {
        server.expect(once(), requestTo(URL)).andRespond(withSuccess("""
                {"feed":{"entry":{"im:name":{"label":"War"},"id":{"attributes":{"im:id":"313742198"}}}}}
                """, JAVASCRIPT));

        assertThat(client.fetchTopSongIds(11)).containsExactly(313742198L);
    }

    // 2026-12-16 일본 스토어의 실제 응답 형태. 협업곡은 이름만 여럿이고 주소는 첫 아티스트의 것
    @Test
    void 피드의_아티스트는_주소의_ID로_하나씩_읽고_협업_표기는_주소의_이름으로_바꾼다() {
        server.expect(once(), requestTo("https://itunes.apple.com/jp/rss/topsongs/limit=100/genre=1231/json"))
                .andRespond(withSuccess("""
                        {"feed":{"entry":[
                          {"im:artist":{"label":"Lee Heemoon, Heosongsewol & NomNom","attributes":{
                            "href":"https://music.apple.com/jp/artist/lee-heemoon/1362388560?uo=2"}}},
                          {"im:artist":{"label":"원셋","attributes":{
                            "href":"https://music.apple.com/jp/artist/%EC%9B%90%EC%85%8B/859020574?uo=2"}}},
                          {"im:artist":{"label":"서액터 & Dept","attributes":{
                            "href":"https://music.apple.com/jp/artist/%EC%84%9C%EC%95%A1%ED%84%B0/1227600844?uo=2"}}},
                          {"im:artist":{"label":"NST & The Soul Sauce meets Kim Yulhee","attributes":{
                            "href":"https://music.apple.com/jp/artist/nst-the-soul-sauce-meets-kim-yulhee/1456098864?uo=2"}}},
                          {"im:artist":{"label":"원셋","attributes":{
                            "href":"https://music.apple.com/jp/artist/%EC%9B%90%EC%85%8B/859020574?uo=2"}}},
                          {"im:artist":{"label":"Various Artists"}}
                        ]}}
                        """, JAVASCRIPT));

        assertThat(client.fetchTopArtists("jp", 1231)).containsExactly(
                new FeedArtist(1362388560L, "lee heemoon"),
                new FeedArtist(859020574L, "원셋"),
                new FeedArtist(1227600844L, "서액터"),
                new FeedArtist(1456098864L, "NST & The Soul Sauce meets Kim Yulhee"));
        server.verify();
    }

    @Test
    void 항목이_없는_피드는_빈_목록이다() {
        server.expect(once(), requestTo(URL)).andRespond(withSuccess("""
                {"feed":{"author":{"name":{"label":"iTunes Store"}},"title":{"label":"iTunes Store: Top Songs"}}}
                """, JAVASCRIPT));

        assertThat(client.fetchTopSongIds(11)).isEmpty();
    }

    @Test
    void 피드_형식이_아니면_빈_목록_대신_예외를_던진다() {
        server.expect(once(), requestTo(URL)).andRespond(withSuccess("{\"results\":[]}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.fetchTopSongIds(11)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void 호출_제한_응답은_감싸지_않고_그대로_던진다() {
        server.expect(once(), requestTo(URL)).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));

        assertThatThrownBy(() -> client.fetchTopSongIds(11)).isInstanceOf(RestClientResponseException.class);
    }
}
