package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.ListenBrainzProperties;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

// ListenBrainz labs API의 비슷한 아티스트. 키는 필요 없지만 연락처가 든 User-Agent가 필수라 없으면 부르지 않음.
// 호출 제한 처리를 위해 HTTP 오류는 감싸지 않고 그대로 전달
@Component
public class ListenBrainzClient {

    static final String SIMILAR_ARTISTS_API = "https://labs.api.listenbrainz.org/similar-artists/json";
    private static final String MBID_PATTERN = "^[0-9a-fA-F-]{36}$";

    // 점수 순 한 명. 이름은 MusicBrainz 표기
    public record SimilarArtist(String mbid, String name, int score) {
    }

    private final RestClient restClient;
    private final ListenBrainzProperties properties;

    public ListenBrainzClient(RestClient.Builder builder, ListenBrainzProperties properties) {
        RestClient.Builder configured = builder.defaultHeader(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE);
        if (properties.configured()) {
            configured = configured.defaultHeader(HttpHeaders.USER_AGENT, properties.userAgent());
        }
        this.restClient = configured.build();
        this.properties = properties;
    }

    public boolean configured() {
        return properties.configured();
    }

    // 자기 자신과 형식이 틀린 값은 빼고 점수 순. 모르는 MBID는 빈 목록
    public List<SimilarArtist> findSimilarArtists(String mbid) {
        JsonNode body;
        try {
            body = restClient.get()
                    .uri(SIMILAR_ARTISTS_API + "?artist_mbids={mbid}&algorithm={algorithm}", mbid,
                            properties.similarAlgorithm())
                    .retrieve()
                    .body(JsonNode.class);
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode() == HttpStatus.NOT_FOUND) {
                return List.of();
            }
            throw e;
        }
        if (body == null || !body.isArray()) {
            throw new IllegalStateException("ListenBrainz 응답 형식이 다릅니다.");
        }
        List<SimilarArtist> artists = new ArrayList<>();
        Set<String> seen = new LinkedHashSet<>();
        for (JsonNode node : body) {
            String similarMbid = node.path("artist_mbid").asText("");
            String name = node.path("name").asText("").trim();
            if (!similarMbid.matches(MBID_PATTERN) || name.isEmpty() || similarMbid.equalsIgnoreCase(mbid)
                    || !seen.add(similarMbid.toLowerCase())) {
                continue;
            }
            artists.add(new SimilarArtist(similarMbid.toLowerCase(), name, node.path("score").asInt(0)));
        }
        artists.sort((a, b) -> Integer.compare(b.score(), a.score()));
        return List.copyOf(artists);
    }
}
