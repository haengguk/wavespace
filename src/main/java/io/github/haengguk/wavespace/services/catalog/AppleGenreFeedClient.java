package io.github.haengguk.wavespace.services.catalog;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// 스토어 장르별 인기곡 구형 피드(itunes.apple.com/us/rss/topsongs). 한국 스토어는 같은 주소가 빈 목록.
// 응답이 text/javascript라 문자열로 받아 해석. HTTP 오류는 호출 제한 처리를 위해 감싸지 않고 그대로 던짐
@Component
public class AppleGenreFeedClient {

    public static final int MAX_LIMIT = 100;

    private static final String DEFAULT_STORE = "us";
    private static final ObjectMapper MAPPER = new ObjectMapper();
    // 예: https://music.apple.com/jp/artist/lee-heemoon/1362388560?uo=2
    private static final Pattern ARTIST_URL = Pattern.compile("/artist/(?:([^/?#]+)/)?(?:id)?(\\d+)(?:[?#]|$)");

    private final RestClient restClient;

    public AppleGenreFeedClient(RestClient.Builder builder) {
        this.restClient = builder.baseUrl("https://itunes.apple.com").build();
    }

    // 피드에 나온 아티스트. 이름은 등록 전 판단용이고, 등록할 때는 iTunes 조회의 이름을 씀
    public record FeedArtist(long itunesArtistId, String name) {
    }

    // 피드 순서 그대로의 트랙 ID
    public List<Long> fetchTopSongIds(int genreId) {
        List<Long> ids = new ArrayList<>();
        entries(DEFAULT_STORE, genreId).forEach(entry -> addId(entry, ids));
        return ids;
    }

    // 처음 나온 순서대로 아티스트마다 하나. country는 소문자 두 글자(us, jp)
    public List<FeedArtist> fetchTopArtists(String country, int genreId) {
        Map<Long, FeedArtist> artists = new LinkedHashMap<>();
        for (JsonNode entry : entries(country, genreId)) {
            artist(entry.path("im:artist"))
                    .ifPresent(artist -> artists.putIfAbsent(artist.itunesArtistId(), artist));
        }
        return List.copyOf(artists.values());
    }

    // 항목이 하나면 배열이 아닌 객체로, 없으면 entry 자체가 빠져서 옴
    private List<JsonNode> entries(String country, int genreId) {
        String body = restClient.get()
                .uri("/{country}/rss/topsongs/limit={limit}/genre={genreId}/json", country, MAX_LIMIT, genreId)
                .retrieve()
                .body(String.class);
        if (body == null || body.isBlank()) {
            throw new IllegalStateException("장르 인기곡 피드 응답이 비어 있습니다.");
        }
        JsonNode feed;
        try {
            feed = MAPPER.readTree(body).path("feed");
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("장르 인기곡 피드를 해석하지 못했습니다.", e);
        }
        if (feed.isMissingNode()) {
            throw new IllegalStateException("장르 인기곡 피드 형식이 바뀌었습니다.");
        }
        JsonNode entry = feed.path("entry");
        List<JsonNode> entries = new ArrayList<>();
        if (entry.isArray()) {
            entry.forEach(entries::add);
        } else if (entry.isObject()) {
            entries.add(entry);
        }
        return entries;
    }

    // 협업곡의 이름은 "A, B & C"처럼 합친 표기인데 주소는 첫 아티스트 한 명의 것.
    // 주소의 이름과 다르면 주소 쪽을 써서 함께한 사람의 이름으로 걸러지지 않게 함
    private static Optional<FeedArtist> artist(JsonNode node) {
        String label = node.path("label").asText("").trim();
        Matcher url = ARTIST_URL.matcher(node.path("attributes").path("href").asText(""));
        if (label.isEmpty() || !url.find()) {
            return Optional.empty();
        }
        String own = url.group(1) == null ? "" : decode(url.group(1)).replace('-', ' ').trim();
        String name = own.isEmpty() || ArtistNames.normalize(own).equals(ArtistNames.normalize(label)) ? label : own;
        try {
            return Optional.of(new FeedArtist(Long.parseLong(url.group(2)), name));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    private static String decode(String slug) {
        try {
            return URLDecoder.decode(slug, StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            return "";
        }
    }

    private static void addId(JsonNode entry, List<Long> ids) {
        String id = entry.path("id").path("attributes").path("im:id").asText(null);
        if (id == null) {
            return;
        }
        try {
            ids.add(Long.valueOf(id));
        } catch (NumberFormatException e) {
            // 숫자가 아닌 ID는 곡으로 찾을 수 없어 건너뜀
        }
    }
}
