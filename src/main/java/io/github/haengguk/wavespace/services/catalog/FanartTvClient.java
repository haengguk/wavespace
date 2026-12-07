package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.FanartProperties;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

// Fanart.tv 음악 아티스트 이미지. 이름이 아닌 MusicBrainz 아티스트 ID로만 조회
// 호출 제한 처리를 위해 HTTP 오류는 감싸지 않고 그대로 전달. 키는 로그·예외 메시지에 남지 않도록 헤더로만 전달
@Component
public class FanartTvClient {

    static final String MUSIC_API = "https://webservice.fanart.tv/v3/music/{mbid}";
    static final Set<String> ASSET_HOSTS = Set.of("assets.fanart.tv", "images.fanart.tv");
    // 예전 응답은 /fanart/music/{mbid}/종류/파일, 지금 응답은 /fanart/{파일} 형식이라 둘 다 이 아래
    static final String ASSET_PATH_PREFIX = "/fanart/";
    private static final Pattern IMAGE_FILE = Pattern.compile("(?i).+[.](jpe?g|png)$");
    private static final int MAX_URL_LENGTH = 512;
    private static final String MBID_PATTERN = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

    // 종류마다 좋아요가 가장 많은 한 장. 없으면 null
    public record ArtistImages(String thumbUrl, String backgroundUrl) {

        public static ArtistImages none() {
            return new ArtistImages(null, null);
        }
    }

    private final RestClient restClient;
    private final boolean configured;

    public FanartTvClient(RestClient.Builder builder, FanartProperties properties) {
        RestClient.Builder configuredBuilder = builder.defaultHeader(HttpHeaders.ACCEPT,
                MediaType.APPLICATION_JSON_VALUE);
        if (properties.configured()) {
            configuredBuilder = configuredBuilder.defaultHeader("api-key", properties.apiKey().trim());
            if (properties.hasClientKey()) {
                configuredBuilder = configuredBuilder.defaultHeader("client-key", properties.clientKey().trim());
            }
        }
        this.restClient = configuredBuilder.build();
        this.configured = properties.configured();
    }

    public boolean configured() {
        return configured;
    }

    // 등록된 이미지가 없으면(404) 빈 결과. 형식이 다른 MBID는 부르지 않고 빈 결과
    public ArtistImages findArtistImages(String musicbrainzId) {
        if (musicbrainzId == null || !musicbrainzId.matches(MBID_PATTERN)) {
            return ArtistImages.none();
        }
        JsonNode body;
        try {
            body = restClient.get().uri(MUSIC_API, musicbrainzId).retrieve().body(JsonNode.class);
        } catch (HttpClientErrorException e) {
            if (e.getStatusCode() == HttpStatus.NOT_FOUND) {
                return ArtistImages.none();
            }
            throw e;
        }
        if (body == null) {
            throw new IllegalStateException("Fanart.tv 응답이 비어 있습니다.");
        }
        // 없는 항목을 200과 오류 본문으로 돌려주는 경우가 있어 본문도 확인
        if ("error".equalsIgnoreCase(body.path("status").asText(""))) {
            String message = body.path("error message").asText("").toLowerCase(Locale.ROOT);
            if (message.contains("not found")) {
                return ArtistImages.none();
            }
            throw new IllegalStateException("Fanart.tv API 오류");
        }
        return new ArtistImages(mostLiked(body.path("artistthumb")).orElse(null),
                mostLiked(body.path("artistbackground")).orElse(null));
    }

    // 좋아요가 같으면 먼저 온 항목. 허용하지 않는 주소는 건너뜀
    private static Optional<String> mostLiked(JsonNode images) {
        String best = null;
        long bestLikes = Long.MIN_VALUE;
        for (JsonNode image : images) {
            Optional<String> url = safeAssetUrl(image.path("url").asText(""));
            if (url.isEmpty()) {
                continue;
            }
            long likes = parseLikes(image.path("likes").asText("0"));
            if (likes > bestLikes) {
                best = url.get();
                bestLikes = likes;
            }
        }
        return Optional.ofNullable(best);
    }

    private static long parseLikes(String value) {
        try {
            return Long.parseLong(value.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    // Fanart.tv 공식 CDN의 이미지 파일만 https로 고쳐 허용. 다른 호스트·포트·계정 정보·쿼리가 있으면 버림
    static Optional<String> safeAssetUrl(String raw) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        URI uri;
        try {
            uri = new URI(raw.trim());
        } catch (URISyntaxException e) {
            return Optional.empty();
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
        String path = uri.getRawPath();
        boolean allowed = (scheme.equals("https") || scheme.equals("http"))
                && ASSET_HOSTS.contains(host)
                && uri.getPort() == -1
                && uri.getRawUserInfo() == null
                && uri.getRawQuery() == null
                && uri.getRawFragment() == null
                && path != null
                && path.startsWith(ASSET_PATH_PREFIX)
                && !path.contains("..")
                && IMAGE_FILE.matcher(path).matches();
        if (!allowed) {
            return Optional.empty();
        }
        String normalized = "https://" + host + path;
        return normalized.length() > MAX_URL_LENGTH ? Optional.empty() : Optional.of(normalized);
    }
}
