package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.WikimediaProperties;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient.CommonsFile;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient.WikidataEntity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class WikimediaClientTests {

    private static final String USER_AGENT = "test-app/1.0 (https://example.invalid)";

    private MockRestServiceServer server;
    private WikimediaClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new WikimediaClient(builder, properties(USER_AGENT));
    }

    private WikimediaProperties properties(String userAgent) {
        return new WikimediaProperties(userAgent, Duration.ofSeconds(1), Duration.ofSeconds(5), 3,
                Duration.ofSeconds(60), 200, Duration.ofDays(30), Duration.ofDays(14));
    }

    @Test
    void 아티스트_ID로_위키데이터를_검색하고_User_Agent를_보낸다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andExpect(queryParam("action", "query"))
                .andExpect(queryParam("list", "search"))
                .andExpect(queryParam("srsearch", "haswbstatement%3AP2850%3D1734551937"))
                .andExpect(header("User-Agent", USER_AGENT))
                .andRespond(withSuccess("{\"query\":{\"search\":[{\"title\":\"Q123456\"}]}}", MediaType.APPLICATION_JSON));

        assertThat(client.findItemByAppleMusicArtistId(1734551937L)).contains("Q123456");

        server.verify();
    }

    @Test
    void MusicBrainz_ID로도_위키데이터를_검색한다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andExpect(queryParam("list", "search"))
                .andExpect(queryParam("srsearch", "haswbstatement%3AP434%3D6533674b-9d30-4328-bdfe-92318e12e53a"))
                .andRespond(withSuccess("{\"query\":{\"search\":[{\"title\":\"Q61847417\"}]}}", MediaType.APPLICATION_JSON));

        assertThat(client.findItemByMusicbrainzId("6533674b-9d30-4328-bdfe-92318e12e53a")).contains("Q61847417");

        server.verify();
    }

    @Test
    void 관련_항목은_한_번에_묶어_이름_Apple_Music_ID_소속_국가를_읽고_없는_항목은_뺀다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andExpect(queryParam("action", "wbgetentities"))
                .andExpect(queryParam("ids", "Q8684%7CQ20%7CQ404"))
                .andRespond(withSuccess("""
                        {"entities":{
                          "Q8684":{"id":"Q8684","labels":{"ko":{"value":"서울"},"en":{"value":"Seoul"}},
                            "claims":{"P17":[{"mainsnak":{"snaktype":"value","datavalue":{"value":{"id":"Q884"}}},"rank":"normal"}]}},
                          "Q20":{"id":"Q20","labels":{"en":{"value":"Member"}},
                            "claims":{"P2850":[{"mainsnak":{"snaktype":"value","datavalue":{"value":"123"}},"rank":"normal"}]}},
                          "Q404":{"id":"Q404","missing":""}
                        }}
                        """, MediaType.APPLICATION_JSON));

        var related = client.findRelatedEntities(java.util.List.of("Q8684", "Q20", "Q404"));

        assertThat(related).containsOnlyKeys("Q8684", "Q20");
        assertThat(related.get("Q8684").label()).isEqualTo("서울");
        assertThat(related.get("Q8684").countryId()).isEqualTo("Q884");
        assertThat(related.get("Q20").label()).isEqualTo("Member");
        assertThat(related.get("Q20").itunesArtistId()).isEqualTo(123L);
        server.verify();
    }

    @Test
    void 검색_결과가_없으면_비어_있다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("{\"query\":{\"search\":[]}}", MediaType.APPLICATION_JSON));

        assertThat(client.findItemByAppleMusicArtistId(1L)).isEmpty();
    }

    @Test
    void 같은_ID에_항목이_둘_이상이면_모호하므로_쓰지_않는다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("{\"query\":{\"search\":[{\"title\":\"Q1\"},{\"title\":\"Q2\"}]}}",
                        MediaType.APPLICATION_JSON));

        assertThat(client.findItemByAppleMusicArtistId(1L)).isEmpty();
    }

    @Test
    void 항목이_아닌_검색_결과는_무시한다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("{\"query\":{\"search\":[{\"title\":\"Property:P2850\"}]}}",
                        MediaType.APPLICATION_JSON));

        assertThat(client.findItemByAppleMusicArtistId(1L)).isEmpty();
    }

    @Test
    void 항목_하나를_한_번에_조회하고_사진_MBID_이름_별칭을_읽는다() {
        String body = """
                {"entities":{"Q13580495":{"id":"Q13580495",
                  "labels":{"ko":{"language":"ko","value":"방탄소년단"},"en":{"language":"en","value":"BTS"}},
                  "aliases":{"ko":[{"language":"ko","value":"비티에스"}],"en":[{"language":"en","value":"Bangtan Boys"}]},
                  "claims":{
                    "P18":[{"rank":"normal","mainsnak":{"snaktype":"value","datavalue":{"value":"BTS.jpg"}}}],
                    "P434":[{"rank":"normal","mainsnak":{"snaktype":"value",
                             "datavalue":{"value":"0d79fe8e-ba27-4859-bb8c-2f255f346853"}}}]
                  }}}}
                """;
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andExpect(queryParam("action", "wbgetentities"))
                .andExpect(queryParam("ids", "Q13580495"))
                .andExpect(queryParam("props", "claims%7Clabels%7Caliases"))
                .andExpect(queryParam("languages", "ko%7Cen"))
                .andExpect(header("User-Agent", USER_AGENT))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        WikidataEntity entity = client.findEntity("Q13580495").orElseThrow();

        assertThat(entity.id()).isEqualTo("Q13580495");
        assertThat(entity.imageFile()).isEqualTo("BTS.jpg");
        assertThat(entity.musicbrainzIds()).containsExactly("0d79fe8e-ba27-4859-bb8c-2f255f346853");
        assertThat(entity.labels()).containsExactly("방탄소년단", "BTS");
        assertThat(entity.aliases()).containsExactly("비티에스", "Bangtan Boys");
        server.verify();
    }

    @Test
    void 출생명은_단일_언어_텍스트에서_읽고_폐기된_값은_건너뛴다() {
        String body = """
                {"entities":{"Q1":{"id":"Q1","labels":{"ko":{"language":"ko","value":"박진영"}},"aliases":{},
                  "claims":{"P1477":[
                    {"rank":"normal","mainsnak":{"snaktype":"value",
                     "datavalue":{"value":{"text":"박진영","language":"ko"},"type":"monolingualtext"}}},
                    {"rank":"deprecated","mainsnak":{"snaktype":"value",
                     "datavalue":{"value":{"text":"옛 이름","language":"ko"},"type":"monolingualtext"}}}
                  ]}}}}
                """;
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        WikidataEntity entity = client.findEntity("Q1").orElseThrow();

        assertThat(entity.birthNames()).containsExactly("박진영");
        assertThat(entity.musicbrainzIds()).isEmpty();
    }

    @Test
    void 사진_속성은_선호_순위를_먼저_쓰고_폐기된_값은_건너뛴다() {
        String body = """
                {"entities":{"Q9":{"id":"Q9","claims":{"P18":[
                  {"rank":"deprecated","mainsnak":{"snaktype":"value","datavalue":{"value":"Old.jpg"}}},
                  {"rank":"normal","mainsnak":{"snaktype":"value","datavalue":{"value":"Normal.jpg"}}},
                  {"rank":"preferred","mainsnak":{"snaktype":"value","datavalue":{"value":"Best photo.jpg"}}}
                ]}}}}
                """;
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThat(client.findEntity("Q9").orElseThrow().imageFile()).isEqualTo("Best photo.jpg");
    }

    @Test
    void 사진_속성이_없거나_값이_없으면_사진은_비어_있다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("{\"entities\":{\"Q1\":{\"id\":\"Q1\",\"claims\":{}}}}",
                        MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("""
                        {"entities":{"Q2":{"id":"Q2","claims":{"P18":[
                          {"rank":"normal","mainsnak":{"snaktype":"somevalue"}}]}}}}
                        """, MediaType.APPLICATION_JSON));

        assertThat(client.findEntity("Q1").orElseThrow().imageFile()).isNull();
        assertThat(client.findEntity("Q2").orElseThrow().imageFile()).isNull();
    }

    @Test
    void MBID는_폐기된_값을_빼고_중복_없이_모두_돌려준다() {
        String body = """
                {"entities":{"Q5":{"id":"Q5","claims":{"P434":[
                  {"rank":"normal","mainsnak":{"snaktype":"value","datavalue":{"value":"aaaa"}}},
                  {"rank":"deprecated","mainsnak":{"snaktype":"value","datavalue":{"value":"old"}}},
                  {"rank":"preferred","mainsnak":{"snaktype":"value","datavalue":{"value":"bbbb"}}},
                  {"rank":"normal","mainsnak":{"snaktype":"value","datavalue":{"value":"aaaa"}}}
                ]}}}}
                """;
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThat(client.findEntity("Q5").orElseThrow().musicbrainzIds()).containsExactly("aaaa", "bbbb");
    }

    @Test
    void 넘겨주기된_항목은_대상_항목의_ID로_읽는다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("{\"entities\":{\"Q200\":{\"id\":\"Q200\",\"claims\":{}}}}",
                        MediaType.APPLICATION_JSON));

        assertThat(client.findEntity("Q100").orElseThrow().id()).isEqualTo("Q200");
    }

    @Test
    void 없는_항목이면_비어_있다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("{\"entities\":{\"Q999\":{\"id\":\"Q999\",\"missing\":\"\"}}}",
                        MediaType.APPLICATION_JSON));

        assertThat(client.findEntity("Q999")).isEmpty();
    }

    @Test
    void 공용_파일의_라이선스와_작성자를_읽고_작성자의_HTML을_정리한다() {
        String body = """
                {"query":{"pages":[{"title":"File:Photo.jpg","imageinfo":[{"width":1200,"height":1600,
                  "mime":"image/jpeg","extmetadata":{
                  "LicenseShortName":{"value":"CC BY-SA 4.0"},
                  "LicenseUrl":{"value":"https://creativecommons.org/licenses/by-sa/4.0"},
                  "Artist":{"value":"<a href=\\"//commons.wikimedia.org/wiki/User:Kim\\">Kim &amp; Lee</a>\\n"}
                }}]}]}}
                """;
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.COMMONS_API)))
                .andExpect(queryParam("prop", "imageinfo"))
                .andExpect(queryParam("iiprop", "extmetadata%7Csize%7Cmime"))
                .andExpect(queryParam("titles", "File%3APhoto.jpg"))
                .andExpect(queryParam("iiextmetadatafilter", "LicenseShortName%7CLicenseUrl%7CArtist"))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        Optional<CommonsFile> file = client.findFileLicense("Photo.jpg");

        assertThat(file).isPresent();
        assertThat(file.get().licenseName()).isEqualTo("CC BY-SA 4.0");
        assertThat(file.get().licenseUrl()).isEqualTo("https://creativecommons.org/licenses/by-sa/4.0");
        assertThat(file.get().author()).isEqualTo("Kim & Lee");
        assertThat(file.get().width()).isEqualTo(1200);
        assertThat(file.get().height()).isEqualTo(1600);
        assertThat(file.get().mime()).isEqualTo("image/jpeg");
    }

    @Test
    void 공용_분류와_페이지_배너를_같은_항목_조회에서_읽는다() {
        String body = """
                {"entities":{"Q3":{"id":"Q3","claims":{
                  "P373":[{"rank":"normal","mainsnak":{"snaktype":"value","datavalue":{"value":"Frank Ocean"}}}],
                  "P948":[{"rank":"normal","mainsnak":{"snaktype":"value","datavalue":{"value":"Ocean banner.jpg"}}}]
                }}}}
                """;
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("{\"entities\":{\"Q4\":{\"id\":\"Q4\",\"claims\":{}}}}",
                        MediaType.APPLICATION_JSON));

        WikidataEntity entity = client.findEntity("Q3").orElseThrow();
        WikidataEntity empty = client.findEntity("Q4").orElseThrow();

        assertThat(entity.commonsCategory()).isEqualTo("Frank Ocean");
        assertThat(entity.pageBanner()).isEqualTo("Ocean banner.jpg");
        assertThat(empty.commonsCategory()).isNull();
        assertThat(empty.pageBanner()).isNull();
    }

    @Test
    void 공용_분류의_파일을_크기_형식_크레딧과_함께_한_번에_읽는다() {
        String body = """
                {"query":{"pages":[
                  {"title":"File:Live stage.jpg","imageinfo":[{"width":2400,"height":1200,"mime":"image/jpeg",
                    "extmetadata":{"LicenseShortName":{"value":"CC BY 2.0"},
                      "LicenseUrl":{"value":"https://creativecommons.org/licenses/by/2.0"},
                      "Artist":{"value":"<b>Kim</b>"}}}]},
                  {"title":"File:No meta.jpg","imageinfo":[{"width":10,"height":10}]},
                  {"title":"Category:Sub","missing":true}
                ]}}
                """;
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.COMMONS_API)))
                .andExpect(queryParam("generator", "categorymembers"))
                .andExpect(queryParam("gcmtitle", "Category%3AFrank%20Ocean"))
                .andExpect(queryParam("gcmtype", "file"))
                .andExpect(queryParam("gcmlimit", String.valueOf(WikimediaClient.CATEGORY_IMAGE_LIMIT)))
                .andExpect(queryParam("iiprop", "extmetadata%7Csize%7Cmime"))
                .andExpect(header("User-Agent", USER_AGENT))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        assertThat(client.findCategoryImages("Frank Ocean")).containsExactly(new CommonsFile("Live stage.jpg", "Kim",
                "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0", 2400, 1200, "image/jpeg"));
        server.verify();
    }

    @Test
    void 파일이_없으면_비어_있다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.COMMONS_API)))
                .andRespond(withSuccess("{\"query\":{\"pages\":[{\"title\":\"File:X.jpg\",\"missing\":true}]}}",
                        MediaType.APPLICATION_JSON));

        assertThat(client.findFileLicense("X.jpg")).isEmpty();
    }

    @Test
    void 파일_이름의_특수문자는_제목_값으로_안전하게_보낸다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.COMMONS_API)))
                .andExpect(queryParam("titles", "File%3AA%26B%20%231%3F.jpg"))
                .andRespond(withSuccess("{\"query\":{\"pages\":[]}}", MediaType.APPLICATION_JSON));

        assertThat(client.findFileLicense("A&B #1?.jpg")).isEmpty();
        server.verify();
    }

    @Test
    void 본문에_API_오류가_있으면_예외로_본다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("{\"error\":{\"code\":\"badvalue\"}}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> client.findItemByAppleMusicArtistId(1L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("badvalue");
    }

    @ParameterizedTest
    @ValueSource(strings = {"cirrussearch-too-busy-error", "ratelimited", "maxlag"})
    void 본문으로_온_일시_오류는_호출기가_기다렸다_다시_시도한다(String code) {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("{\"error\":{\"code\":\"" + code + "\"}}", MediaType.APPLICATION_JSON));
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withSuccess("{\"query\":{\"search\":[{\"title\":\"Q1\"}]}}", MediaType.APPLICATION_JSON));
        List<Duration> waits = new ArrayList<>();
        ThrottledCaller caller = new ThrottledCaller("위키미디어", Duration.ZERO, Duration.ofSeconds(5), 3,
                Duration.ofSeconds(60), waits::add, System::nanoTime);

        assertThat(caller.call(() -> client.findItemByAppleMusicArtistId(1L))).contains("Q1");

        assertThat(waits).containsExactly(Duration.ofSeconds(5));
        server.verify();
    }

    @Test
    void 호출_제한_응답은_감싸지_않고_Retry_After를_읽을_수_있게_던진다() {
        server.expect(once(), requestTo(org.hamcrest.Matchers.startsWith(WikimediaClient.WIKIDATA_API)))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS).header("Retry-After", "9"));

        assertThatThrownBy(() -> client.findItemByAppleMusicArtistId(1L))
                .isInstanceOf(RestClientResponseException.class)
                .satisfies(e -> assertThat(ThrottledCaller.retryAfter((RestClientResponseException) e))
                        .hasValue(Duration.ofSeconds(9)));
    }

    @Test
    void User_Agent가_비어_있으면_설정되지_않은_것으로_본다() {
        assertThat(properties("").configured()).isFalse();
        assertThat(properties("  ").configured()).isFalse();
        assertThat(properties(USER_AGENT).configured()).isTrue();
    }
}
