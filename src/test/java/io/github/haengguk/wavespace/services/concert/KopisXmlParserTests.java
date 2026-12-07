package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.models.ConcertTicketLink;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// 응답 예시는 2026-12-02 실제 KOPIS 응답을 줄인 것
class KopisXmlParserTests {

    static final String XML_HEADER = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>";

    static final String DETAIL = XML_HEADER + """
            <dbs><db><mt20id>PF307938</mt20id><mt13id>FC000328-01</mt13id>
            <prfnm>이고도 정규 1집 발매 기념 단독 공연: 외곽의 사람</prfnm><frstregdt>2026-12-01 14:23:54</frstregdt>
            <prfpdfrom>2026.12.26</prfpdfrom><prfpdto>2026.12.26</prfpdto>
            <fcltynm>KT&amp;G 상상마당 라이브홀 [마포] (KT&amp;G 상상마당 라이브홀 [마포] )</fcltynm>
            <prfcast>이고도</prfcast><prfcrew> </prfcrew><prfruntime>1시간 30분</prfruntime><prfage>전체 관람가</prfage>
            <entrpsnm>컴퍼니에스에스(주)</entrpsnm><entrpsnmP> </entrpsnmP><entrpsnmA>컴퍼니에스에스(주)</entrpsnmA>
            <entrpsnmH>KT&amp;G 상상마당, 컴퍼니에스에스(주)</entrpsnmH><entrpsnmS>KT&amp;G 상상마당</entrpsnmS>
            <pcseguidance>전석 55,000원</pcseguidance>
            <poster>http://www.kopis.or.kr/upload/pfmPoster/PF_PF307938_261201_142353.jpg</poster><sty> </sty>
            <area>서울특별시</area><genrenm>대중음악</genrenm><openrun>N</openrun><visit>N</visit><festival>N</festival>
            <updatedate>2026-12-01 15:00:03.039801</updatedate><prfstate>공연예정</prfstate><mt10id>FC000328</mt10id>
            <dtguidance>토요일(18:00)</dtguidance>
            <relates><relate><relatenm>멜론티켓</relatenm>
            <relateurl>https://ticket.melon.com/performance/index.htm?prodId=214412</relateurl></relate>
            <relate><relatenm>이상한 링크</relatenm><relateurl>javascript:alert(1)</relateurl></relate></relates>
            </db></dbs>
            """;

    static final String VENUE = XML_HEADER + """
            <dbs><db><fcltynm>KT&amp;G 상상마당 라이브홀 [마포]</fcltynm><mt10id>FC000328</mt10id><mt13cnt>3</mt13cnt>
            <telno>02-2014-2024</telno><relateurl>http://www.sangsangmadang.com/</relateurl>
            <adres>서울특별시 마포구 어울마당로 65 (서교동)</adres><la>37.550925000000000</la><lo>126.92114200000003</lo>
            </db></dbs>
            """;

    static byte[] bytes(String xml) {
        return xml.getBytes(StandardCharsets.UTF_8);
    }

    static String listRow(String kopisId, String title, String from, String to) {
        return "<db><mt20id>" + kopisId + "</mt20id><prfnm>" + title + "</prfnm><prfpdfrom>" + from
                + "</prfpdfrom><prfpdto>" + to + "</prfpdto><fcltynm>수상한창고</fcltynm>"
                + "<poster>http://www.kopis.or.kr/upload/pfmPoster/PF_" + kopisId + ".png</poster>"
                + "<area>서울특별시</area><genrenm>대중음악</genrenm><openrun>N</openrun><prfstate>공연예정</prfstate></db>";
    }

    @Test
    void 목록은_공연_요약과_걸러_내기_전_행_수를_돌려준다() {
        String xml = XML_HEADER + "<dbs>"
                + listRow("PF307939", "수상한스테이지 (12.11)", "2026.12.11", "2026.12.11")
                + "<db><mt20id>PF247431</mt20id><prfnm>Special GIG [성수]</prfnm><prfpdfrom>2024.08.31</prfpdfrom>"
                + "<prfpdto>2026.12.19</prfpdto><fcltynm>entry55 [성수]</fcltynm><poster></poster>"
                + "<area> </area><genrenm>대중음악</genrenm><openrun>Y</openrun></db>"
                // 기간이 거꾸로 된 행은 버림
                + listRow("PF1", "잘못된 기간", "2026.12.20", "2026.12.19")
                + "</dbs>";

        KopisListPage page = KopisXmlParser.parseList(bytes(xml));

        assertThat(page.rowCount()).isEqualTo(3);
        assertThat(page.concerts()).hasSize(2);
        KopisConcertSummary first = page.concerts().get(0);
        assertThat(first.kopisId()).isEqualTo("PF307939");
        assertThat(first.listing().title()).isEqualTo("수상한스테이지 (12.11)");
        assertThat(first.listing().startDate()).isEqualTo(LocalDate.of(2026, 12, 11));
        assertThat(first.listing().posterUrl())
                .isEqualTo("https://kopis.or.kr/upload/pfmPoster/PF_PF307939.png");
        assertThat(first.listing().genreName()).isEqualTo("대중음악");
        KopisConcertSummary openRun = page.concerts().get(1);
        assertThat(openRun.listing().openRun()).isTrue();
        assertThat(openRun.listing().posterUrl()).isNull();
        assertThat(openRun.listing().area()).isNull();
    }

    @Test
    void 결과가_없으면_빈_dbs로_온다() {
        KopisListPage page = KopisXmlParser.parseList(bytes(XML_HEADER + "<dbs/>"));

        assertThat(page.concerts()).isEmpty();
        assertThat(page.rowCount()).isZero();
    }

    @Test
    void 상세는_안내_문장과_예매처를_원문대로_담고_웹_주소가_아닌_예매처는_버린다() {
        KopisConcertDetail detail = KopisXmlParser.parseDetail(bytes(DETAIL)).orElseThrow();

        assertThat(detail.kopisId()).isEqualTo("PF307938");
        assertThat(detail.facilityId()).isEqualTo("FC000328");
        assertThat(detail.listing().venueName()).isEqualTo("KT&G 상상마당 라이브홀 [마포]");
        assertThat(detail.details().castText()).isEqualTo("이고도");
        assertThat(detail.details().crewText()).isNull();
        assertThat(detail.details().priceText()).isEqualTo("전석 55,000원");
        assertThat(detail.details().scheduleText()).isEqualTo("토요일(18:00)");
        assertThat(detail.details().producerText())
                .isEqualTo("주최 KT&G 상상마당, 컴퍼니에스에스(주) · 주관 KT&G 상상마당 · 기획 컴퍼니에스에스(주)");
        assertThat(detail.details().kopisUpdatedAt()).isEqualTo(LocalDateTime.of(2026, 12, 1, 15, 0, 3));
        assertThat(detail.details().foreignTour()).isFalse();
        assertThat(detail.details().ticketLinks()).containsExactly(new ConcertTicketLink("멜론티켓",
                "https://ticket.melon.com/performance/index.htm?prodId=214412"));
    }

    @Test
    void 시설은_좌표를_소수_여섯째_자리로_맞춘다() {
        KopisVenue venue = KopisXmlParser.parseVenue(bytes(VENUE)).orElseThrow();

        assertThat(venue.facilityId()).isEqualTo("FC000328");
        assertThat(venue.address()).isEqualTo("서울특별시 마포구 어울마당로 65 (서교동)");
        assertThat(venue.latitude()).isEqualTo(new BigDecimal("37.550925"));
        assertThat(venue.longitude()).isEqualTo(new BigDecimal("126.921142"));
        assertThat(venue.homepageUrl()).isEqualTo("http://www.sangsangmadang.com/");
    }

    @Test
    void 상세의_시설명은_관_이름이_다를_때만_괄호로_남긴다() {
        assertThat(KopisXmlParser.displayVenueName("성산아트홀 (소극장)")).isEqualTo("성산아트홀 (소극장)");
        assertThat(KopisXmlParser.displayVenueName("롤링홀 (롤링홀)")).isEqualTo("롤링홀");
        assertThat(KopisXmlParser.displayVenueName("무신사 개러지 (구. 왓챠홀) (무신사 개러지 (구. 왓챠홀) )"))
                .isEqualTo("무신사 개러지 (구. 왓챠홀)");
        assertThat(KopisXmlParser.displayVenueName("엑스코(exco) (제2전시장(동관))"))
                .isEqualTo("엑스코(exco) (제2전시장(동관))");
        assertThat(KopisXmlParser.displayVenueName("장충체육관")).isEqualTo("장충체육관");
    }

    @Test
    void 포스터는_KOPIS_주소만_https로_바꾸고_다른_http_주소는_버린다() {
        assertThat(KopisXmlParser.posterUrl("http://www.kopis.or.kr/upload/a.png"))
                .isEqualTo("https://kopis.or.kr/upload/a.png");
        assertThat(KopisXmlParser.posterUrl("https://www.kopis.or.kr/upload/a.png"))
                .isEqualTo("https://kopis.or.kr/upload/a.png");
        assertThat(KopisXmlParser.posterUrl("http://example.com/a.png")).isNull();
        assertThat(KopisXmlParser.posterUrl("https://example.com/a.png")).isEqualTo("https://example.com/a.png");
    }

    @Test
    void 결과_코드는_예외로_알리고_02는_키_문제로_구분한다() {
        String rowsOver = XML_HEADER + "<dbs><db><returncode>06</returncode>"
                + "<errmsg>최대 조회수는 100건까지 가능합니다.</errmsg></db></dbs>";
        String keyMissing = XML_HEADER + "<dbs><db><returncode>02</returncode>"
                + "<errmsg>SERVICE KEY IS NOT REGISTERED ERROR</errmsg></db></dbs>";

        assertThatThrownBy(() -> KopisXmlParser.parseList(bytes(rowsOver)))
                .isInstanceOfSatisfying(KopisException.class, e -> {
                    assertThat(e.code()).isEqualTo("06");
                    assertThat(e.keyProblem()).isFalse();
                });
        assertThatThrownBy(() -> KopisXmlParser.parseList(bytes(keyMissing)))
                .isInstanceOfSatisfying(KopisException.class, e -> assertThat(e.keyProblem()).isTrue());
    }

    @Test
    void 데이터_없음_코드는_빈_결과다() {
        String noData = XML_HEADER + "<dbs><db><returncode>04</returncode><errmsg>NO DATA</errmsg></db></dbs>";

        assertThat(KopisXmlParser.parseList(bytes(noData)).concerts()).isEmpty();
        assertThat(KopisXmlParser.parseDetail(bytes(noData))).isEmpty();
    }

    @Test
    void DOCTYPE가_든_응답은_외부_엔티티를_읽지_않고_거부한다() {
        String xxe = XML_HEADER + "<!DOCTYPE dbs [<!ENTITY x SYSTEM \"file:///etc/passwd\">]>"
                + "<dbs><db><mt20id>PF1</mt20id><prfnm>&x;</prfnm></db></dbs>";

        assertThatThrownBy(() -> KopisXmlParser.parseList(bytes(xxe))).isInstanceOf(KopisException.class);
    }

    @Test
    void XML이_아닌_응답은_KOPIS_예외다() {
        assertThatThrownBy(() -> KopisXmlParser.parseList(bytes("<html><body>error</body></html>")))
                .isInstanceOf(KopisException.class);
        assertThatThrownBy(() -> KopisXmlParser.parseList(new byte[0])).isInstanceOf(KopisException.class);
    }
}
