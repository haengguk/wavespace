package io.github.haengguk.wavespace.services.setlist;

import io.github.haengguk.wavespace.config.SetlistFmProperties;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Optional;

@Component
public class SetlistFmClient {

    static final String BASE_URL = "https://api.setlist.fm/rest/1.0";
    static final String API_KEY_HEADER = "x-api-key";
    private static final DateTimeFormatter EVENT_DATE = DateTimeFormatter.ofPattern("dd-MM-yyyy");

    private final RestClient restClient;
    private final boolean configured;

    // 기본 응답이 XML이라 JSON을 명시
    public SetlistFmClient(RestClient.Builder builder, SetlistFmProperties properties) {
        RestClient.Builder configuredBuilder = builder.defaultHeader(HttpHeaders.ACCEPT,
                MediaType.APPLICATION_JSON_VALUE);
        if (properties.configured()) {
            configuredBuilder = configuredBuilder.defaultHeader(API_KEY_HEADER, properties.apiKey());
        }
        this.restClient = configuredBuilder.build();
        this.configured = properties.configured();
    }

    public boolean configured() {
        return configured;
    }

    // 최근 공연부터 한 페이지 20건. 아티스트가 없거나 페이지를 넘으면 404
    public SetlistFmResponse.Page artistSetlists(String mbid, int page) {
        try {
            SetlistFmResponse.Page body = restClient.get()
                    .uri(BASE_URL + "/artist/{mbid}/setlists?p={page}", mbid, page)
                    .retrieve()
                    .body(SetlistFmResponse.Page.class);
            return body == null ? SetlistFmResponse.Page.empty(page) : body;
        } catch (HttpClientErrorException.NotFound e) {
            return SetlistFmResponse.Page.empty(page);
        }
    }

    // 첫 페이지(20건)만. date가 있으면 그날 하루, 없으면 year 한 해. countryCode가 null이면 국가 조건 없음
    public SetlistFmResponse.Page searchSetlists(String mbid, String countryCode, Integer year, LocalDate date) {
        UriComponentsBuilder uri = UriComponentsBuilder.fromUriString(BASE_URL + "/search/setlists")
                .queryParam("artistMbid", mbid)
                .queryParam("p", 1);
        if (countryCode != null) {
            uri.queryParam("countryCode", countryCode);
        }
        if (date != null) {
            uri.queryParam("date", EVENT_DATE.format(date));
        } else if (year != null) {
            uri.queryParam("year", year);
        }
        URI target = uri.encode().build().toUri();
        try {
            SetlistFmResponse.Page body = restClient.get().uri(target).retrieve().body(SetlistFmResponse.Page.class);
            return body == null ? SetlistFmResponse.Page.empty(1) : body;
        } catch (HttpClientErrorException.NotFound e) {
            return SetlistFmResponse.Page.empty(1);
        }
    }

    public Optional<SetlistFmResponse.Setlist> setlist(String setlistId) {
        try {
            return Optional.ofNullable(restClient.get()
                    .uri(BASE_URL + "/setlist/{id}", setlistId)
                    .retrieve()
                    .body(SetlistFmResponse.Setlist.class));
        } catch (HttpClientErrorException.NotFound e) {
            return Optional.empty();
        }
    }
}
