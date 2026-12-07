package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.ChartType;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

// Apple 공식 차트 피드. HTTP 오류는 호출 제한 처리를 위해 감싸지 않고 그대로 던진다.
@Component
public class AppleChartClient {

    public static final int MAX_LIMIT = 200;

    // artistId·releaseDate는 신보 수집용. 피드에 없거나 해석할 수 없으면 null
    public record ChartFeedEntry(long id, String name, String artistName, String artworkUrl, String url,
            Long artistId, LocalDate releaseDate) {

        public ChartFeedEntry(long id, String name, String artistName, String artworkUrl, String url) {
            this(id, name, artistName, artworkUrl, url, null, null);
        }
    }

    public record ChartFeed(LocalDateTime updated, List<ChartFeedEntry> entries) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record FeedResponse(Feed feed) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Feed(String updated, List<Result> results) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Result(String id, String name, String artistName, String artistId, String releaseDate,
            String artworkUrl100, String url) {
    }

    private final RestClient restClient;

    public AppleChartClient(RestClient.Builder builder) {
        this.restClient = builder.baseUrl("https://rss.marketingtools.apple.com").build();
    }

    public ChartFeed fetch(String country, ChartType type, int limit) {
        if (limit < 1 || limit > MAX_LIMIT) {
            throw new IllegalArgumentException("차트 개수는 1~" + MAX_LIMIT + " 사이여야 합니다.");
        }
        String kind = type == ChartType.SONGS ? "songs" : "albums";
        FeedResponse response = restClient.get()
                .uri("/api/v2/{country}/music/most-played/{limit}/{kind}.json",
                        country.toLowerCase(Locale.ROOT), limit, kind)
                .retrieve()
                .body(FeedResponse.class);
        if (response == null || response.feed() == null || response.feed().results() == null) {
            throw new IllegalStateException("차트 피드 응답이 비어 있습니다.");
        }
        return new ChartFeed(parseUpdated(response.feed().updated()), toEntries(response.feed().results()));
    }

    private List<ChartFeedEntry> toEntries(List<Result> results) {
        List<ChartFeedEntry> entries = new ArrayList<>();
        for (Result result : results) {
            Long id = parseId(result.id());
            if (id == null || result.name() == null) {
                continue;
            }
            entries.add(new ChartFeedEntry(id, result.name(), result.artistName(),
                    httpsOrNull(result.artworkUrl100()), httpsOrNull(result.url()),
                    parseId(result.artistId()), parseDate(result.releaseDate())));
        }
        return entries;
    }

    private Long parseId(String id) {
        try {
            return id == null ? null : Long.valueOf(id);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    // '2026-11-30' 형식의 스토어 발매일
    private LocalDate parseDate(String date) {
        if (date == null || date.length() < 10) {
            return null;
        }
        try {
            return LocalDate.parse(date.substring(0, 10));
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    // 화면에서 링크와 이미지로 쓰므로 https 주소만 받는다.
    private String httpsOrNull(String url) {
        return url != null && url.startsWith("https://") ? url : null;
    }

    private LocalDateTime parseUpdated(String updated) {
        if (updated == null) {
            return LocalDateTime.now();
        }
        try {
            return ZonedDateTime.parse(updated, DateTimeFormatter.RFC_1123_DATE_TIME)
                    .withZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime();
        } catch (DateTimeParseException e) {
            return LocalDateTime.now();
        }
    }
}
