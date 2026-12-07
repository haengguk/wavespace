package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.MusicBrainzProperties;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// MusicBrainz에 등록된 Apple Music 아티스트 링크로 MBID 조회. 이름 검색은 쓰지 않음
// 호출 제한 처리를 위해 HTTP 오류는 감싸지 않고 그대로 전달
@Component
public class MusicBrainzClient {

    static final String URL_LOOKUP_API = "https://musicbrainz.org/ws/2/url";
    static final String ARTIST_LOOKUP_API = "https://musicbrainz.org/ws/2/artist/";
    // music.apple.com/{국가}/artist/{이름 조각}/{ID} 또는 /artist/{ID}
    private static final Pattern APPLE_MUSIC_ARTIST_URL =
            Pattern.compile("^https?://(?:itunes|music)\\.apple\\.com/(?:[a-z]{2}/)?artist/(?:[^/?#]+/)?(?:id)?(\\d{1,18})(?:[/?#].*)?$");
    // MusicBrainz는 국가 코드가 든 주소를 그대로 저장하므로 흔한 두 스토어 주소를 차례로 확인
    static final List<String> STORE_COUNTRIES = List.of("us", "kr");

    private final RestClient restClient;
    private final boolean configured;

    public MusicBrainzClient(RestClient.Builder builder, MusicBrainzProperties properties) {
        RestClient.Builder configuredBuilder = builder.defaultHeader(HttpHeaders.ACCEPT,
                MediaType.APPLICATION_JSON_VALUE);
        if (properties.configured()) {
            configuredBuilder = configuredBuilder.defaultHeader(HttpHeaders.USER_AGENT, properties.userAgent());
        }
        this.restClient = configuredBuilder.build();
        this.configured = properties.configured();
    }

    public boolean configured() {
        return configured;
    }

    // 한 스토어 주소에 연결된 아티스트 MBID 목록. 링크가 등록되지 않았으면 빈 목록
    public List<String> findArtistIdsByAppleMusicUrl(String storeCountry, long itunesArtistId) {
        String resource = "https://music.apple.com/" + storeCountry + "/artist/" + itunesArtistId;
        JsonNode body;
        try {
            body = restClient.get()
                    .uri(URL_LOOKUP_API + "?resource={resource}&inc=artist-rels&fmt=json", resource)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode() == HttpStatus.NOT_FOUND) {
                return List.of();
            }
            throw e;
        }
        if (body == null) {
            throw new IllegalStateException("MusicBrainz 응답이 비어 있습니다.");
        }
        // 같은 아티스트가 스트리밍·구매 같은 관계 유형별로 반복되므로 중복 제거
        Set<String> artistIds = new LinkedHashSet<>();
        for (JsonNode relation : body.path("relations")) {
            String artistId = relation.path("artist").path("id").asText("");
            if (!artistId.isBlank()) {
                artistIds.add(artistId);
            }
        }
        return List.copyOf(artistIds);
    }

    // 아티스트에 등록된 Apple Music 링크의 아티스트 ID. 링크가 없거나 MBID를 모르면 빈 목록
    public List<Long> findAppleMusicArtistIds(String mbid) {
        JsonNode body;
        try {
            body = restClient.get()
                    .uri(ARTIST_LOOKUP_API + "{mbid}?inc=url-rels&fmt=json", mbid)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode() == HttpStatus.NOT_FOUND) {
                return List.of();
            }
            throw e;
        }
        if (body == null) {
            throw new IllegalStateException("MusicBrainz 응답이 비어 있습니다.");
        }
        Set<Long> ids = new LinkedHashSet<>();
        for (JsonNode relation : body.path("relations")) {
            Matcher matcher = APPLE_MUSIC_ARTIST_URL.matcher(relation.path("url").path("resource").asText(""));
            if (matcher.matches()) {
                ids.add(Long.valueOf(matcher.group(1)));
            }
        }
        return List.copyOf(ids);
    }
}
