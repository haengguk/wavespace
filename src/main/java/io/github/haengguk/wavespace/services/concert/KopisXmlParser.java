package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.models.ConcertDetails;
import io.github.haengguk.wavespace.models.ConcertListing;
import io.github.haengguk.wavespace.models.ConcertTicketLink;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.xml.sax.ErrorHandler;
import org.xml.sax.SAXException;
import org.xml.sax.SAXParseException;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

// KOPIS XML 해석. 새 운영 의존성 없이 JDK DOM 사용. 외부 응답이라 DTD와 외부 엔티티 차단
final class KopisXmlParser {

    static final String OK = "00";
    static final String NO_DATA = "04";
    static final Pattern KOPIS_ID = Pattern.compile("^PF\\d{1,14}$");
    static final Pattern FACILITY_ID = Pattern.compile("^FC\\d{1,14}$");

    private static final DateTimeFormatter PERIOD_DATE = DateTimeFormatter.ofPattern("yyyy.MM.dd");
    private static final DateTimeFormatter UPDATED_AT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final String POSTER_HOST = "https://kopis.or.kr/";
    // 응답의 포스터 주소는 http라 HTTPS 화면에서 혼합 콘텐츠. https://kopis.or.kr/로 바꾸면 바로 200
    private static final List<String> KOPIS_HOSTS = List.of(
            "http://www.kopis.or.kr/", "https://www.kopis.or.kr/", "http://kopis.or.kr/");
    private static final int MAX_TICKET_NAME = 100;
    private static final int MAX_TICKET_URL = 1000;
    // 표시 순서는 주최, 주관, 기획, 제작
    private static final Map<String, String> PRODUCER_ROLES = new LinkedHashMap<>();

    static {
        PRODUCER_ROLES.put("entrpsnmH", "주최");
        PRODUCER_ROLES.put("entrpsnmS", "주관");
        PRODUCER_ROLES.put("entrpsnmA", "기획");
        PRODUCER_ROLES.put("entrpsnmP", "제작");
    }

    private static final ErrorHandler FAIL_ON_ERROR = new ErrorHandler() {
        @Override
        public void warning(SAXParseException exception) {
        }

        @Override
        public void error(SAXParseException exception) throws SAXException {
            throw exception;
        }

        @Override
        public void fatalError(SAXParseException exception) throws SAXException {
            throw exception;
        }
    };

    private KopisXmlParser() {
    }

    static KopisListPage parseList(byte[] body) {
        List<Element> rows = rows(body);
        List<KopisConcertSummary> concerts = new ArrayList<>();
        for (Element row : rows) {
            String kopisId = kopisId(row);
            ConcertListing listing = listing(row);
            if (kopisId != null && listing != null) {
                concerts.add(new KopisConcertSummary(kopisId, listing));
            }
        }
        return new KopisListPage(concerts, rows.size());
    }

    static Optional<KopisConcertDetail> parseDetail(byte[] body) {
        return rows(body).stream().findFirst().map(KopisXmlParser::detail);
    }

    static Optional<KopisVenue> parseVenue(byte[] body) {
        return rows(body).stream().findFirst().map(KopisXmlParser::venue);
    }

    private static KopisConcertDetail detail(Element row) {
        String kopisId = kopisId(row);
        ConcertListing listed = listing(row);
        if (kopisId == null || listed == null) {
            return null;
        }
        ConcertListing listing = new ConcertListing(listed.title(), listed.genreName(), listed.startDate(),
                listed.endDate(), displayVenueName(listed.venueName()), listed.area(), listed.posterUrl(),
                listed.openRun());
        ConcertDetails details = new ConcertDetails(
                text(row, "prfcast"),
                text(row, "prfcrew"),
                text(row, "prfruntime"),
                text(row, "prfage"),
                text(row, "pcseguidance"),
                text(row, "dtguidance"),
                producer(row),
                "Y".equals(text(row, "visit")),
                "Y".equals(text(row, "festival")),
                dateTime(text(row, "updatedate")),
                ticketLinks(row));
        String facilityId = text(row, "mt10id");
        return new KopisConcertDetail(kopisId, listing,
                facilityId != null && FACILITY_ID.matcher(facilityId).matches() ? facilityId : null, details);
    }

    private static KopisVenue venue(Element row) {
        String facilityId = text(row, "mt10id");
        String name = text(row, "fcltynm");
        if (facilityId == null || !FACILITY_ID.matcher(facilityId).matches() || name == null) {
            return null;
        }
        BigDecimal latitude = coordinate(text(row, "la"), 90);
        BigDecimal longitude = coordinate(text(row, "lo"), 180);
        // 좌표가 없는 시설은 0으로 오는 경우가 있어 둘 다 0이면 버림
        if (latitude != null && longitude != null && latitude.signum() == 0 && longitude.signum() == 0) {
            latitude = null;
            longitude = null;
        }
        return new KopisVenue(facilityId, name, text(row, "adres"), latitude, longitude,
                webUrl(text(row, "relateurl")));
    }

    private static ConcertListing listing(Element row) {
        String title = text(row, "prfnm");
        LocalDate startDate = date(text(row, "prfpdfrom"));
        LocalDate endDate = date(text(row, "prfpdto"));
        String venueName = text(row, "fcltynm");
        if (title == null || startDate == null || endDate == null || venueName == null
                || endDate.isBefore(startDate)) {
            return null;
        }
        return new ConcertListing(title, text(row, "genrenm"), startDate, endDate, venueName, text(row, "area"),
                posterUrl(text(row, "poster")), "Y".equals(text(row, "openrun")));
    }

    private static String kopisId(Element row) {
        String kopisId = text(row, "mt20id");
        return kopisId != null && KOPIS_ID.matcher(kopisId).matches() ? kopisId : null;
    }

    // 상세의 시설명은 "시설 (관)". 관 이름이 시설 이름과 같으면 반복을 지움
    static String displayVenueName(String detailName) {
        if (detailName == null || !detailName.endsWith(")")) {
            return detailName;
        }
        int open = detailName.lastIndexOf(" (");
        while (open > 0) {
            String facility = detailName.substring(0, open).strip();
            String hall = detailName.substring(open + 2, detailName.length() - 1).strip();
            if (hall.equals(facility)) {
                return facility;
            }
            if (balanced(hall)) {
                return hall.isEmpty() ? facility : facility + " (" + hall + ")";
            }
            open = detailName.lastIndexOf(" (", open - 1);
        }
        return detailName;
    }

    private static boolean balanced(String value) {
        int depth = 0;
        for (char ch : value.toCharArray()) {
            if (ch == '(') {
                depth++;
            } else if (ch == ')' && --depth < 0) {
                return false;
            }
        }
        return depth == 0;
    }

    private static String producer(Element row) {
        List<String> parts = new ArrayList<>();
        for (Map.Entry<String, String> role : PRODUCER_ROLES.entrySet()) {
            String name = text(row, role.getKey());
            if (name != null) {
                parts.add(role.getValue() + " " + name);
            }
        }
        return parts.isEmpty() ? text(row, "entrpsnm") : String.join(" · ", parts);
    }

    private static List<ConcertTicketLink> ticketLinks(Element row) {
        Element relates = child(row, "relates");
        if (relates == null) {
            return List.of();
        }
        List<ConcertTicketLink> links = new ArrayList<>();
        for (Element relate : children(relates, "relate")) {
            String url = webUrl(text(relate, "relateurl"));
            if (url == null || url.length() > MAX_TICKET_URL) {
                continue;
            }
            String name = text(relate, "relatenm");
            if (name != null && name.length() > MAX_TICKET_NAME) {
                name = name.substring(0, MAX_TICKET_NAME);
            }
            links.add(new ConcertTicketLink(name, url));
        }
        return links;
    }

    static String posterUrl(String url) {
        if (url == null) {
            return null;
        }
        for (String host : KOPIS_HOSTS) {
            if (url.startsWith(host)) {
                return POSTER_HOST + url.substring(host.length());
            }
        }
        return url.startsWith("https://") ? url : null;
    }

    // 링크로만 쓰므로 http도 허용. javascript: 같은 다른 스킴은 버림
    private static String webUrl(String url) {
        if (url == null) {
            return null;
        }
        String lower = url.toLowerCase(Locale.ROOT);
        return lower.startsWith("https://") || lower.startsWith("http://") ? url : null;
    }

    private static BigDecimal coordinate(String value, int limit) {
        if (value == null) {
            return null;
        }
        try {
            BigDecimal number = new BigDecimal(value);
            if (number.abs().compareTo(BigDecimal.valueOf(limit)) > 0) {
                return null;
            }
            return number.setScale(6, RoundingMode.HALF_UP);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static LocalDate date(String value) {
        if (value == null) {
            return null;
        }
        try {
            return LocalDate.parse(value, PERIOD_DATE);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    // 수정일은 마이크로초까지 오고 최초 등록일은 초까지만 와서 초까지만 사용
    private static LocalDateTime dateTime(String value) {
        if (value == null || value.length() < 19) {
            return null;
        }
        try {
            return LocalDateTime.parse(value.substring(0, 19), UPDATED_AT);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static List<Element> rows(byte[] body) {
        Element root = parse(body).getDocumentElement();
        if (!"dbs".equals(root.getTagName())) {
            throw new KopisException(null, "KOPIS 응답의 최상위 요소가 dbs가 아님");
        }
        List<Element> rows = children(root, "db");
        if (!rows.isEmpty()) {
            String code = text(rows.get(0), "returncode");
            if (NO_DATA.equals(code)) {
                return List.of();
            }
            if (code != null && !OK.equals(code)) {
                throw new KopisException(code, "KOPIS 결과 코드 " + code + ": " + text(rows.get(0), "errmsg"));
            }
        }
        return rows;
    }

    private static Document parse(byte[] body) {
        if (body == null || body.length == 0) {
            throw new KopisException(null, "KOPIS 응답 본문이 비어 있음");
        }
        try {
            DocumentBuilder builder = factory().newDocumentBuilder();
            builder.setErrorHandler(FAIL_ON_ERROR);
            return builder.parse(new ByteArrayInputStream(body));
        } catch (ParserConfigurationException e) {
            throw new IllegalStateException("XML 파서 설정 실패", e);
        } catch (SAXException | IOException e) {
            throw new KopisException("KOPIS 응답을 XML로 해석하지 못함", e);
        }
    }

    private static DocumentBuilderFactory factory() throws ParserConfigurationException {
        DocumentBuilderFactory factory = DocumentBuilderFactory.newDefaultInstance();
        factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
        factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        factory.setXIncludeAware(false);
        factory.setExpandEntityReferences(false);
        return factory;
    }

    private static Element child(Element parent, String tagName) {
        for (Node node = parent.getFirstChild(); node != null; node = node.getNextSibling()) {
            if (node instanceof Element element && tagName.equals(element.getTagName())) {
                return element;
            }
        }
        return null;
    }

    private static List<Element> children(Element parent, String tagName) {
        List<Element> elements = new ArrayList<>();
        for (Node node = parent.getFirstChild(); node != null; node = node.getNextSibling()) {
            if (node instanceof Element element && tagName.equals(element.getTagName())) {
                elements.add(element);
            }
        }
        return elements;
    }

    // 빈 값이 공백 한 칸(<sty> </sty>)으로 오고 탭이 섞여 있어 공백을 하나로 모음
    private static String text(Element parent, String tagName) {
        Element element = child(parent, tagName);
        if (element == null) {
            return null;
        }
        String value = element.getTextContent().replaceAll("\\s+", " ").strip();
        return value.isEmpty() ? null : value;
    }
}
