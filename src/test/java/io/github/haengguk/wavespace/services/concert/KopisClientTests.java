package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.config.KopisProperties;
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
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.client.ExpectedCount.once;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class KopisClientTests {

    private static final String KEY = "test-kopis-key";
    private static final MediaType XML_UTF8 = MediaType.parseMediaType("text/xml;charset=UTF-8");

    private MockRestServiceServer server;
    private KopisClient client;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        client = new KopisClient(builder, properties(KEY));
    }

    private static KopisProperties properties(String key) {
        return new KopisProperties(key, Duration.ZERO, Duration.ofSeconds(10), 0, Duration.ofSeconds(60));
    }

    @Test
    void 목록은_기간과_페이지와_장르를_보내고_수정일_조건은_있을_때만_붙인다() {
        String body = KopisXmlParserTests.XML_HEADER + "<dbs>"
                + KopisXmlParserTests.listRow("PF307939", "수상한스테이지", "2026.12.11", "2026.12.11") + "</dbs>";
        server.expect(once(), requestTo(startsWith(KopisClient.BASE_URL + "/pblprfr?")))
                .andExpect(queryParam("service", KEY))
                .andExpect(queryParam("stdate", "20261201"))
                .andExpect(queryParam("eddate", "20261231"))
                .andExpect(queryParam("cpage", "2"))
                .andExpect(queryParam("rows", "100"))
                .andExpect(queryParam("shcate", "CCCD"))
                .andExpect(request -> assertThat(request.getURI().getQuery()).doesNotContain("afterdate"))
                .andRespond(withSuccess(body, XML_UTF8));
        server.expect(once(), requestTo(startsWith(KopisClient.BASE_URL + "/pblprfr?")))
                .andExpect(queryParam("afterdate", "20261130"))
                .andRespond(withSuccess(KopisXmlParserTests.XML_HEADER + "<dbs/>", XML_UTF8));

        KopisListPage page = client.fetchConcerts("CCCD", LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31), 2,
                null);
        KopisListPage modified = client.fetchConcerts("CCCD", LocalDate.of(2026, 12, 1),
                LocalDate.of(2026, 12, 31), 1, LocalDate.of(2026, 11, 30));

        assertThat(page.concerts()).extracting(KopisConcertSummary::kopisId).containsExactly("PF307939");
        assertThat(modified.concerts()).isEmpty();
        server.verify();
    }

    @Test
    void 상세와_시설은_ID를_경로에_넣어_조회한다() {
        server.expect(once(), requestTo(KopisClient.BASE_URL + "/pblprfr/PF307938?service=" + KEY))
                .andRespond(withSuccess(KopisXmlParserTests.DETAIL, XML_UTF8));
        server.expect(once(), requestTo(KopisClient.BASE_URL + "/prfplc/FC000328?service=" + KEY))
                .andRespond(withSuccess(KopisXmlParserTests.VENUE, XML_UTF8));

        assertThat(client.fetchConcert("PF307938")).map(KopisConcertDetail::facilityId).contains("FC000328");
        assertThat(client.fetchVenue("FC000328")).map(KopisVenue::name).contains("KT&G 상상마당 라이브홀 [마포]");
        server.verify();
    }

    @Test
    void 방화벽_차단_응답은_재시도할_수_있게_HTTP_예외로_던진다() {
        server.expect(once(), requestTo(startsWith(KopisClient.BASE_URL)))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST).body("<HTML><H1>Request Blocked</H1></HTML>")
                        .contentType(MediaType.TEXT_HTML));

        assertThatThrownBy(() -> client.fetchConcert("PF1"))
                .isInstanceOfSatisfying(HttpClientErrorException.class,
                        e -> assertThat(e.getStatusCode().value()).isEqualTo(400));
    }

    @Test
    void 서비스_키가_비어_있으면_설정되지_않은_것으로_본다() {
        assertThat(new KopisClient(RestClient.builder(), properties(" ")).configured()).isFalse();
        assertThat(client.configured()).isTrue();
    }
}
