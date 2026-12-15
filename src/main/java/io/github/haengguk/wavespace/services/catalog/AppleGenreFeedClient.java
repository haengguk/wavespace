package io.github.haengguk.wavespace.services.catalog;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.List;

// 미국 스토어 장르별 인기곡 구형 피드(itunes.apple.com/us/rss/topsongs). 한국 스토어는 같은 주소가 빈 목록.
// 응답이 text/javascript라 문자열로 받아 해석. HTTP 오류는 호출 제한 처리를 위해 감싸지 않고 그대로 던짐
@Component
public class AppleGenreFeedClient {

    public static final int MAX_LIMIT = 100;

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private final RestClient restClient;

    public AppleGenreFeedClient(RestClient.Builder builder) {
        this.restClient = builder.baseUrl("https://itunes.apple.com").build();
    }

    // 피드 순서 그대로의 트랙 ID. 항목이 하나면 배열이 아닌 객체로, 없으면 entry 자체가 빠져서 옴
    public List<Long> fetchTopSongIds(int genreId) {
        String body = restClient.get()
                .uri("/us/rss/topsongs/limit={limit}/genre={genreId}/json", MAX_LIMIT, genreId)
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
        JsonNode entries = feed.path("entry");
        List<Long> ids = new ArrayList<>();
        if (entries.isArray()) {
            entries.forEach(entry -> addId(entry, ids));
        } else if (entries.isObject()) {
            addId(entries, ids);
        }
        return ids;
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
