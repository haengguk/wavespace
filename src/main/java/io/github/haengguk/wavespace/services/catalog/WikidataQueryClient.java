package io.github.haengguk.wavespace.services.catalog;

import com.fasterxml.jackson.databind.JsonNode;
import io.github.haengguk.wavespace.config.WikimediaProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.ClientHttpRequestFactory;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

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

    // MusicBrainz ID(P434)로 Apple Music 아티스트 ID를 찾음. 한국 항목이면 ?korea가 채워짐
    private static final String ARTISTS_BY_MBID = """
            SELECT DISTINCT ?mbid ?apple ?korea WHERE {
              VALUES ?mbid { %s }
              ?item wdt:P434 ?mbid ; wdt:P2850 ?apple .
              OPTIONAL { ?item wdt:P27|wdt:P495 ?korea FILTER(?korea = wd:Q884) }
            }
            """;
    // 질의 하나에 담는 MusicBrainz ID 수
    static final int MAX_MBIDS = 200;

    public record AppleArtist(long itunesArtistId, boolean korean) {
    }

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
        JsonNode rows = rows(body);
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

    // MusicBrainz ID마다 Apple 아티스트. Apple ID가 여러 개면 어느 쪽인지 알 수 없어 뺌
    public Map<String, AppleArtist> findAppleArtists(Collection<String> musicbrainzIds) {
        if (musicbrainzIds.size() > MAX_MBIDS) {
            throw new IllegalArgumentException("한 번에 물을 수 있는 MusicBrainz ID는 " + MAX_MBIDS + "개까지입니다.");
        }
        String values = musicbrainzIds.stream().filter(mbid -> mbid.matches(MBID_PATTERN))
                .map(mbid -> '"' + mbid + '"')
                .collect(Collectors.joining(" "));
        if (values.isEmpty()) {
            return Map.of();
        }
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("query", ARTISTS_BY_MBID.formatted(values));
        form.add("format", "json");
        // 200개를 담으면 GET 주소로는 너무 길어 본문으로 보냄
        JsonNode rows = rows(restClient.post()
                .uri(QUERY_API)
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(JsonNode.class));
        Map<String, Set<String>> appleIds = new LinkedHashMap<>();
        Set<String> korean = new HashSet<>();
        for (JsonNode row : rows) {
            String mbid = value(row, "mbid");
            appleIds.computeIfAbsent(mbid, key -> new LinkedHashSet<>()).add(value(row, "apple"));
            if (row.has("korea")) {
                korean.add(mbid);
            }
        }
        Map<String, AppleArtist> artists = new LinkedHashMap<>();
        appleIds.forEach((mbid, ids) -> {
            String appleId = ids.iterator().next();
            if (ids.size() == 1 && appleId.matches(ITUNES_ID_PATTERN)) {
                artists.put(mbid, new AppleArtist(Long.parseLong(appleId), korean.contains(mbid)));
            }
        });
        return artists;
    }

    private static JsonNode rows(JsonNode body) {
        JsonNode rows = body == null ? null : body.path("results").path("bindings");
        if (rows == null || !rows.isArray()) {
            throw new IllegalStateException("위키데이터 질의 응답 형식이 다릅니다.");
        }
        return rows;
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
