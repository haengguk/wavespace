package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.MusicBrainzProperties;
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
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// MusicBrainz에 등록된 Apple Music 아티스트 링크로 MBID 조회. 링크가 없으면 이름 검색 후보와 음반 제목을 호출자가 대조
// 호출 제한 처리를 위해 HTTP 오류는 감싸지 않고 그대로 전달
@Component
public class MusicBrainzClient {

    static final String URL_LOOKUP_API = "https://musicbrainz.org/ws/2/url";
    static final String ARTIST_LOOKUP_API = "https://musicbrainz.org/ws/2/artist/";
    static final String ARTIST_SEARCH_API = "https://musicbrainz.org/ws/2/artist";
    static final String RELEASE_GROUP_BROWSE_API = "https://musicbrainz.org/ws/2/release-group";
    // music.apple.com/{국가}/artist/{이름 조각}/{ID} 또는 /artist/{ID}
    private static final Pattern APPLE_MUSIC_ARTIST_URL =
            Pattern.compile("^https?://(?:itunes|music)\\.apple\\.com/(?:[a-z]{2}/)?artist/(?:[^/?#]+/)?(?:id)?(\\d{1,18})(?:[/?#].*)?$");
    // MusicBrainz는 국가 코드가 든 주소를 그대로 저장하므로 흔한 두 스토어 주소를 차례로 확인
    static final List<String> STORE_COUNTRIES = List.of("us", "kr");
    private static final int SEARCH_LIMIT = 5;
    // 한 번 조회로 받는 최대 수. 음반이 더 많은 아티스트도 겹치는 제목 하나만 찾으면 되므로 넘기지 않음
    private static final int RELEASE_GROUP_LIMIT = 100;
    // Lucene 질의에서 따옴표 안의 문자열을 깨뜨리는 문자
    private static final Pattern LUCENE_QUOTED_SPECIAL = Pattern.compile("([\"\\\\])");

    // 이름 검색 후보. aliases는 MusicBrainz 별칭 이름
    public record ArtistCandidate(String id, String name, int score, List<String> aliases) {
    }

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
        return findArtistIdsByResource("https://music.apple.com/" + storeCountry + "/artist/" + itunesArtistId);
    }

    // 예전 iTunes 스토어 주소(itunes.apple.com/{국가}/artist/id{ID})로 등록된 링크. 오래 활동한 아티스트에 남아 있음
    public List<String> findArtistIdsByLegacyItunesUrl(String storeCountry, long itunesArtistId) {
        return findArtistIdsByResource("https://itunes.apple.com/" + storeCountry + "/artist/id" + itunesArtistId);
    }

    private List<String> findArtistIdsByResource(String resource) {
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

    // 이름·별칭이 정확히 같은 아티스트를 찾는 검색. 점수 순 상위 몇 명
    public List<ArtistCandidate> searchArtists(String name) {
        String quoted = LUCENE_QUOTED_SPECIAL.matcher(name).replaceAll("\\\\$1");
        String query = "artist:\"" + quoted + "\" OR alias:\"" + quoted + "\"";
        JsonNode body = restClient.get()
                .uri(ARTIST_SEARCH_API + "?query={query}&limit={limit}&fmt=json", query, SEARCH_LIMIT)
                .retrieve()
                .body(JsonNode.class);
        if (body == null) {
            throw new IllegalStateException("MusicBrainz 응답이 비어 있습니다.");
        }
        List<ArtistCandidate> candidates = new ArrayList<>();
        for (JsonNode artist : body.path("artists")) {
            String id = artist.path("id").asText("");
            if (id.isBlank()) {
                continue;
            }
            List<String> aliases = new ArrayList<>();
            for (JsonNode alias : artist.path("aliases")) {
                String aliasName = alias.path("name").asText("");
                if (!aliasName.isBlank()) {
                    aliases.add(aliasName);
                }
            }
            candidates.add(new ArtistCandidate(id, artist.path("name").asText(""), artist.path("score").asInt(0),
                    List.copyOf(aliases)));
        }
        return candidates;
    }

    // 아티스트의 음반 묶음(release group) 제목. MBID를 모르면 빈 목록
    public List<String> findReleaseGroupTitles(String mbid) {
        JsonNode body;
        try {
            body = restClient.get()
                    .uri(RELEASE_GROUP_BROWSE_API + "?artist={mbid}&limit={limit}&fmt=json", mbid,
                            RELEASE_GROUP_LIMIT)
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
        List<String> titles = new ArrayList<>();
        for (JsonNode group : body.path("release-groups")) {
            String title = group.path("title").asText("");
            if (!title.isBlank()) {
                titles.add(title);
            }
        }
        return titles;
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
