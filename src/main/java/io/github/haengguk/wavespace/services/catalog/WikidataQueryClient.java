package io.github.haengguk.wavespace.services.catalog;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.haengguk.wavespace.config.WikimediaProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

// 위키데이터 질의 서비스(SPARQL). 수백 명을 한 번에 찾는 질의가 5~7초 걸려 공용 응답 제한(5초)을 쓰지 않음.
// HTTP 오류는 호출 제한 처리를 위해 감싸지 않고 그대로 던짐
@Component
public class WikidataQueryClient {

    static final String QUERY_API = "https://query.wikidata.org/sparql";
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(2);
    private static final Duration READ_TIMEOUT = Duration.ofSeconds(30);
    private static final String ITUNES_ID_PATTERN = "\\d{1,18}";
    private static final String MBID_PATTERN = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";

    // 국적(P27)이나 원산지(P495)가 대한민국(Q884)이고 Apple Music 아티스트 ID(P2850)가 있는 항목과 MusicBrainz ID(P434)
    private static final String KOREAN_ARTISTS = """
            SELECT ?apple ?mbid ?ko ?en WHERE {
              { ?item wdt:P27 wd:Q884 } UNION { ?item wdt:P495 wd:Q884 }
              ?item wdt:P2850 ?apple .
              OPTIONAL { ?item wdt:P434 ?mbid }
              OPTIONAL { ?item rdfs:label ?ko FILTER(LANG(?ko) = "ko") }
              OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
            }
            """;

    // musicbrainzId는 하나로 정해지지 않으면 null
    public record KoreanArtist(long itunesArtistId, String name, String musicbrainzId) {
    }

    private final RestClient restClient;

    @Autowired
    public WikidataQueryClient(RestClient.Builder builder, WikimediaProperties properties) {
        this(builder.requestFactory(requestFactory()), properties.userAgent());
    }

    WikidataQueryClient(RestClient.Builder builder, String userAgent) {
        RestClient.Builder configured = builder.defaultHeader(HttpHeaders.ACCEPT, "application/sparql-results+json");
        if (userAgent != null && !userAgent.isBlank()) {
            configured = configured.defaultHeader(HttpHeaders.USER_AGENT, userAgent);
        }
        this.restClient = configured.build();
    }

    // Apple 아티스트마다 하나. 한 아티스트에 MBID가 여럿이면 줄이 나뉘어 옴
    public List<KoreanArtist> findKoreanArtists() {
        JsonNode body = restClient.get()
                .uri(QUERY_API + "?query={query}&format=json", KOREAN_ARTISTS)
                .retrieve()
                .body(JsonNode.class);
        JsonNode rows = body == null ? null : body.path("results").path("bindings");
        if (rows == null || !rows.isArray()) {
            throw new IllegalStateException("위키데이터 질의 응답 형식이 다릅니다.");
        }
        Map<Long, String> names = new LinkedHashMap<>();
        Map<Long, Set<String>> mbids = new LinkedHashMap<>();
        for (JsonNode row : rows) {
            // 사람이 채운 값이라 숫자가 아닌 ID도 섞여 있음
            String appleId = value(row, "apple");
            if (!appleId.matches(ITUNES_ID_PATTERN)) {
                continue;
            }
            Long itunesArtistId = Long.valueOf(appleId);
            names.putIfAbsent(itunesArtistId, name(row, appleId));
            Set<String> known = mbids.computeIfAbsent(itunesArtistId, id -> new LinkedHashSet<>());
            String mbid = value(row, "mbid").toLowerCase(Locale.ROOT);
            if (mbid.matches(MBID_PATTERN)) {
                known.add(mbid);
            }
        }
        List<KoreanArtist> artists = new ArrayList<>();
        names.forEach((id, name) -> {
            Set<String> known = mbids.get(id);
            artists.add(new KoreanArtist(id, name, known.size() == 1 ? known.iterator().next() : null));
        });
        return List.copyOf(artists);
    }

    private static String name(JsonNode row, String fallback) {
        String korean = value(row, "ko");
        String english = value(row, "en");
        return !korean.isEmpty() ? korean : !english.isEmpty() ? english : fallback;
    }

    private static String value(JsonNode row, String variable) {
        return row.path(variable).path("value").asText("").trim();
    }

    private static ClientHttpRequestFactory requestFactory() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(CONNECT_TIMEOUT);
        factory.setReadTimeout(READ_TIMEOUT);
        return factory;
    }
}
