package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.config.KopisProperties;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

// 서비스 키가 쿼리 변수라 요청 주소가 담긴 예외 메시지는 호출하는 쪽에서도 로그에 남기지 않음
@Component
public class KopisClient {

    // 문서 예시는 http지만 http 요청은 400 Request Blocked
    static final String BASE_URL = "https://kopis.or.kr/openApi/restful";
    public static final int MAX_ROWS = 100;

    private final RestClient restClient;
    private final KopisProperties properties;

    public KopisClient(RestClient.Builder builder, KopisProperties properties) {
        this.restClient = builder.build();
        this.properties = properties;
    }

    public boolean configured() {
        return properties.configured();
    }

    // updatedAfter가 있으면 그날 이후 등록·수정된 공연만
    public KopisListPage fetchConcerts(String genre, LocalDate from, LocalDate to, int page, LocalDate updatedAfter) {
        Map<String, Object> variables = new HashMap<>();
        variables.put("key", properties.serviceKey());
        variables.put("from", DateTimeFormatter.BASIC_ISO_DATE.format(from));
        variables.put("to", DateTimeFormatter.BASIC_ISO_DATE.format(to));
        variables.put("page", page);
        variables.put("rows", MAX_ROWS);
        variables.put("genre", genre);
        String uri = BASE_URL + "/pblprfr?service={key}&stdate={from}&eddate={to}&cpage={page}&rows={rows}"
                + "&shcate={genre}";
        if (updatedAfter != null) {
            variables.put("after", DateTimeFormatter.BASIC_ISO_DATE.format(updatedAfter));
            uri += "&afterdate={after}";
        }
        return KopisXmlParser.parseList(get(uri, variables));
    }

    public Optional<KopisConcertDetail> fetchConcert(String kopisId) {
        return KopisXmlParser.parseDetail(get(BASE_URL + "/pblprfr/{id}?service={key}",
                Map.of("id", kopisId, "key", properties.serviceKey())));
    }

    public Optional<KopisVenue> fetchVenue(String facilityId) {
        return KopisXmlParser.parseVenue(get(BASE_URL + "/prfplc/{id}?service={key}",
                Map.of("id", facilityId, "key", properties.serviceKey())));
    }

    // 인코딩은 XML 선언을 따르도록 바이트로 받음
    private byte[] get(String uri, Map<String, ?> variables) {
        return restClient.get().uri(uri, variables).retrieve().body(byte[].class);
    }
}
