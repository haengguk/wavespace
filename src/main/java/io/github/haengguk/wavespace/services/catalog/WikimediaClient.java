package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.WikimediaProperties;
import io.github.haengguk.wavespace.services.catalog.WikidataInfoParser.InfoClaims;
import io.github.haengguk.wavespace.services.catalog.WikidataInfoParser.RelatedEntity;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.HtmlUtils;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

// 위키데이터와 위키미디어 공용의 일반 API 클라이언트.
// 항목은 이름이 아닌 Apple Music 아티스트 ID(P2850)나 MusicBrainz 아티스트 ID(P434)로만 검색.
// HTTP 오류는 호출 제한 처리를 위해 감싸지 않고 그대로 던짐
@Component
public class WikimediaClient {

    static final String WIKIDATA_API = "https://www.wikidata.org/w/api.php";
    static final String COMMONS_API = "https://commons.wikimedia.org/w/api.php";
    private static final int MAX_SEARCH_RESULTS = 2;
    private static final int MAX_AUTHOR_LENGTH = 255;
    // 검색 서버 혼잡, 호출 제한, 복제 지연. 본문으로 오지만 잠시 뒤 다시 부르면 되는 오류
    private static final Set<String> TRANSIENT_ERRORS = Set.of("cirrussearch-too-busy-error", "ratelimited", "maxlag");

    static final String PHOTO_PROPERTY = "P18";
    static final String MUSICBRAINZ_ARTIST_PROPERTY = "P434";
    static final String APPLE_MUSIC_ARTIST_PROPERTY = "P2850";
    static final String BIRTH_NAME_PROPERTY = "P1477";
    static final String COMMONS_CATEGORY_PROPERTY = "P373";
    static final String PAGE_BANNER_PROPERTY = "P948";
    // 배너 후보를 고르는 데 충분하고 응답이 커지지 않는 수
    static final int CATEGORY_IMAGE_LIMIT = 20;
    // wbgetentities가 한 번에 받는 항목 수 상한
    static final int ENTITY_BATCH_SIZE = 50;
    // 공연 출연진이 한국어 또는 영어로 적히므로 두 언어 이름만 사용
    private static final List<String> NAME_LANGUAGES = List.of("ko", "en");

    // 공용 파일의 작성자와 라이선스. 허용 여부는 호출한 쪽이 ImageLicensePolicy로 판단한다.
    // 크기와 형식은 응답에 없으면 0과 빈 문자열
    public record CommonsFile(String fileName, String author, String licenseName, String licenseUrl, int width,
            int height, String mime) {
    }

    // 위키데이터 항목에서 쓰는 값. 이름은 한국어·영어 순, 사진이 없으면 imageFile은 null.
    // birthNames는 사람 항목의 출생명(P1477). 대표 이름이 본명인지 가리는 데 사용
    // commonsCategory(P373)와 pageBanner(P948)는 머리말 배경 후보. 없으면 null
    // info는 정보 카드 값(출생·결성, 출신, 멤버, 레이블, 웹사이트, SNS). 이름이 필요한 값은 Q-ID로 담김
    public record WikidataEntity(String id, String imageFile, List<String> musicbrainzIds, List<String> labels,
            List<String> aliases, List<String> birthNames, String commonsCategory, String pageBanner,
            InfoClaims info) {

        public WikidataEntity(String id, String imageFile, List<String> musicbrainzIds, List<String> labels,
                List<String> aliases, List<String> birthNames, String commonsCategory, String pageBanner) {
            this(id, imageFile, musicbrainzIds, labels, aliases, birthNames, commonsCategory, pageBanner,
                    InfoClaims.EMPTY);
        }
    }

    private final RestClient restClient;

    public WikimediaClient(RestClient.Builder builder, WikimediaProperties properties) {
        RestClient.Builder configured = builder;
        if (properties.configured()) {
            configured = configured.defaultHeader(HttpHeaders.USER_AGENT, properties.userAgent());
        }
        this.restClient = configured.build();
    }

    public Optional<String> findItemByAppleMusicArtistId(long artistId) {
        return findSingleItem(APPLE_MUSIC_ARTIST_PROPERTY, String.valueOf(artistId));
    }

    // Apple Music ID가 적히지 않은 항목용. 국내 인디 아티스트처럼 MusicBrainz ID만 적힌 항목이 있음
    public Optional<String> findItemByMusicbrainzId(String musicbrainzId) {
        return findSingleItem(MUSICBRAINZ_ARTIST_PROPERTY, musicbrainzId);
    }

    // 같은 ID를 가진 항목이 정확히 하나일 때만 사용. 없거나 둘 이상이면 빈 값
    private Optional<String> findSingleItem(String property, String value) {
        JsonNode body = get(WIKIDATA_API + "?action=query&list=search&srsearch={query}&srlimit="
                + MAX_SEARCH_RESULTS + "&format=json&formatversion=2", "haswbstatement:" + property + "=" + value);
        List<String> items = new ArrayList<>();
        for (JsonNode hit : body.path("query").path("search")) {
            String title = hit.path("title").asText("");
            if (title.matches("Q\\d+")) {
                items.add(title);
            }
        }
        return items.size() == 1 ? Optional.of(items.get(0)) : Optional.empty();
    }

    // 사진(P18), MusicBrainz 아티스트 ID(P434), 출생명(P1477), 공용 분류(P373), 페이지 배너(P948),
    // 정보 카드 속성, 한국어·영어 이름과 별칭을 한 번의 호출로 조회
    public Optional<WikidataEntity> findEntity(String wikidataId) {
        JsonNode body = get(WIKIDATA_API + "?action=wbgetentities&ids={ids}&props=claims|labels|aliases"
                + "&languages=" + String.join("|", NAME_LANGUAGES) + "&format=json&formatversion=2", wikidataId);
        // 넘겨주기(redirect)된 항목은 다른 ID 키로 오므로 첫 항목을 사용
        for (JsonNode entity : body.path("entities")) {
            if (entity.has("missing")) {
                return Optional.empty();
            }
            JsonNode claims = entity.path("claims");
            return Optional.of(new WikidataEntity(
                    entity.path("id").asText(wikidataId),
                    preferredValue(claims.path(PHOTO_PROPERTY)).orElse(null),
                    distinctValues(claims.path(MUSICBRAINZ_ARTIST_PROPERTY)),
                    labels(entity.path("labels")),
                    aliases(entity.path("aliases")),
                    monolingualTexts(claims.path(BIRTH_NAME_PROPERTY)),
                    preferredValue(claims.path(COMMONS_CATEGORY_PROPERTY)).orElse(null),
                    preferredValue(claims.path(PAGE_BANNER_PROPERTY)).orElse(null),
                    WikidataInfoParser.claims(entity)));
        }
        return Optional.empty();
    }

    // 장소·멤버·그룹·레이블 이름을 한국어·영어로 묶어 조회. Apple Music ID(P2850)와 소속 국가(P17)도 함께 읽음.
    // 없는 항목은 결과에서 빠짐
    public Map<String, RelatedEntity> findRelatedEntities(List<String> ids) {
        Map<String, RelatedEntity> related = new LinkedHashMap<>();
        for (int from = 0; from < ids.size(); from += ENTITY_BATCH_SIZE) {
            String batch = String.join("|", ids.subList(from, Math.min(from + ENTITY_BATCH_SIZE, ids.size())));
            JsonNode body = get(WIKIDATA_API + "?action=wbgetentities&ids={ids}&props=claims|labels"
                    + "&languages=" + String.join("|", NAME_LANGUAGES) + "&format=json&formatversion=2", batch);
            for (JsonNode entity : body.path("entities")) {
                if (!entity.has("missing")) {
                    RelatedEntity found = WikidataInfoParser.related(entity);
                    related.put(found.id(), found);
                }
            }
        }
        return related;
    }

    public Optional<CommonsFile> findFileLicense(String fileName) {
        JsonNode body = get(COMMONS_API + "?action=query&prop=imageinfo&iiprop=extmetadata|size|mime"
                + "&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist&titles={title}"
                + "&format=json&formatversion=2", "File:" + fileName);
        for (JsonNode page : body.path("query").path("pages")) {
            if (page.path("missing").asBoolean(false)) {
                continue;
            }
            Optional<CommonsFile> file = commonsFile(fileName, page);
            if (file.isPresent()) {
                return file;
            }
        }
        return Optional.empty();
    }

    // 분류에 바로 든 파일만(하위 분류 제외). 분류가 없으면 빈 목록
    public List<CommonsFile> findCategoryImages(String categoryName) {
        String category = categoryName.startsWith("Category:") ? categoryName : "Category:" + categoryName;
        JsonNode body = get(COMMONS_API + "?action=query&generator=categorymembers&gcmtitle={title}&gcmtype=file"
                + "&gcmlimit=" + CATEGORY_IMAGE_LIMIT + "&prop=imageinfo&iiprop=extmetadata|size|mime"
                + "&iiextmetadatafilter=LicenseShortName|LicenseUrl|Artist&format=json&formatversion=2", category);
        List<CommonsFile> files = new ArrayList<>();
        for (JsonNode page : body.path("query").path("pages")) {
            String title = page.path("title").asText("");
            if (page.path("missing").asBoolean(false) || !title.startsWith("File:")) {
                continue;
            }
            commonsFile(title.substring("File:".length()), page).ifPresent(files::add);
        }
        return List.copyOf(files);
    }

    private static Optional<CommonsFile> commonsFile(String fileName, JsonNode page) {
        JsonNode info = page.path("imageinfo").path(0);
        JsonNode metadata = info.path("extmetadata");
        if (metadata.isMissingNode()) {
            return Optional.empty();
        }
        return Optional.of(new CommonsFile(
                fileName,
                plainText(metadata.path("Artist").path("value").asText("")),
                metadata.path("LicenseShortName").path("value").asText(""),
                metadata.path("LicenseUrl").path("value").asText(""),
                info.path("width").asInt(0),
                info.path("height").asInt(0),
                info.path("mime").asText("")));
    }

    private JsonNode get(String uriTemplate, String variable) {
        JsonNode body = restClient.get().uri(uriTemplate, variable).retrieve().body(JsonNode.class);
        if (body == null) {
            throw new IllegalStateException("위키미디어 응답이 비어 있습니다.");
        }
        // MediaWiki는 오류도 200으로 돌려주므로 본문의 error를 확인
        if (body.has("error")) {
            String code = body.path("error").path("code").asText("unknown");
            if (TRANSIENT_ERRORS.contains(code)) {
                // 일시 오류 하나로 수집 전체가 끊기지 않도록 호출기가 다시 시도하는 503으로 바꿈
                throw HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, code, HttpHeaders.EMPTY,
                        new byte[0], null);
            }
            throw new IllegalStateException("위키미디어 API 오류: " + code);
        }
        return body;
    }

    // 폐기 순위와 값 없는 항목은 건너뛰고 선호 순위 값을 먼저 사용
    private static Optional<String> preferredValue(JsonNode claims) {
        String normal = null;
        for (JsonNode claim : claims) {
            Optional<String> value = usableValue(claim);
            if (value.isEmpty()) {
                continue;
            }
            if ("preferred".equals(claim.path("rank").asText("normal"))) {
                return value;
            }
            if (normal == null) {
                normal = value.get();
            }
        }
        return Optional.ofNullable(normal);
    }

    private static List<String> distinctValues(JsonNode claims) {
        Set<String> values = new LinkedHashSet<>();
        for (JsonNode claim : claims) {
            usableValue(claim).ifPresent(values::add);
        }
        return List.copyOf(values);
    }

    private static Optional<String> usableValue(JsonNode claim) {
        JsonNode snak = claim.path("mainsnak");
        String value = snak.path("datavalue").path("value").asText("").trim();
        boolean usable = !"deprecated".equals(claim.path("rank").asText("normal"))
                && "value".equals(snak.path("snaktype").asText(""))
                && !value.isBlank();
        return usable ? Optional.of(value) : Optional.empty();
    }

    // 단일 언어 텍스트 값은 {text, language} 객체로 옴
    private static List<String> monolingualTexts(JsonNode claims) {
        Set<String> values = new LinkedHashSet<>();
        for (JsonNode claim : claims) {
            JsonNode snak = claim.path("mainsnak");
            String text = snak.path("datavalue").path("value").path("text").asText("").trim();
            if (!"deprecated".equals(claim.path("rank").asText("normal"))
                    && "value".equals(snak.path("snaktype").asText("")) && !text.isEmpty()) {
                values.add(text);
            }
        }
        return List.copyOf(values);
    }

    private static List<String> labels(JsonNode labels) {
        List<String> values = new ArrayList<>();
        for (String language : NAME_LANGUAGES) {
            String value = labels.path(language).path("value").asText("").trim();
            if (!value.isEmpty()) {
                values.add(value);
            }
        }
        return values;
    }

    private static List<String> aliases(JsonNode aliases) {
        List<String> values = new ArrayList<>();
        for (String language : NAME_LANGUAGES) {
            for (JsonNode alias : aliases.path(language)) {
                String value = alias.path("value").asText("").trim();
                if (!value.isEmpty()) {
                    values.add(value);
                }
            }
        }
        return values;
    }

    // 작성자 값은 HTML이므로 태그를 떼고 공백을 정리한다.
    static String plainText(String html) {
        String text = HtmlUtils.htmlUnescape(html.replaceAll("<[^>]*>", " ")).replaceAll("\\s+", " ").trim();
        return text.length() > MAX_AUTHOR_LENGTH ? text.substring(0, MAX_AUTHOR_LENGTH) : text;
    }
}
