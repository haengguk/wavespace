package io.github.haengguk.wavespace.services;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import io.github.haengguk.wavespace.repositories.YoutubeVideoRepository;
import io.github.haengguk.wavespace.repositories.YoutubeVideoRepository.StoredVideo;
import io.github.haengguk.wavespace.security.RateLimitRule;
import io.github.haengguk.wavespace.security.RateLimiter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Slf4j
@Service
public class YoutubeService {

    // API 약관의 보관 한도는 30일. 하루 한 번인 정리 작업이 지울 때까지의 시간을 빼고 29일
    static final Duration RETENTION = Duration.ofDays(29);
    // 영상이 없던 곡은 나중에 올라올 수 있어 일찍 다시 검색
    static final Duration NOT_FOUND_RETENTION = Duration.ofDays(7);

    // 하루 검색 횟수가 초기화되는 시간대. 한국 시간으로 오후 5시, 서머타임에는 오후 4시
    private static final ZoneId QUOTA_ZONE = ZoneId.of("America/Los_Angeles");
    // 초기화가 늦게 반영될 수 있는 시간과, 그동안 다시 확인하는 간격
    private static final Duration RESET_DELAY = Duration.ofHours(1);
    private static final Duration RESET_RECHECK = Duration.ofMinutes(10);

    private static final String SERVICE_NAME = "YouTube";
    // youtube_videos.query 길이
    private static final int MAX_STORED_QUERY_LENGTH = 300;

    private final RestClient restClient;
    private final YoutubeVideoRepository videoRepository;
    private final RateLimiter rateLimiter;
    private final Clock clock;
    private final String apiKey;
    // 메모리에만 보관. 서버를 다시 켜면 첫 검색에서 다시 알아냄
    private volatile Instant quotaPausedUntil = Instant.MIN;

    public YoutubeService(RestClient.Builder builder, YoutubeVideoRepository videoRepository, RateLimiter rateLimiter,
            Clock clock, @Value("${youtube.api.key:}") String apiKey) {
        this.videoRepository = videoRepository;
        this.rateLimiter = rateLimiter;
        this.clock = clock;
        this.apiKey = apiKey;
        MappingJackson2HttpMessageConverter converter = new MappingJackson2HttpMessageConverter();
        converter.setSupportedMediaTypes(Collections.singletonList(MediaType.APPLICATION_JSON));

        this.restClient = builder
                .baseUrl("https://www.googleapis.com/youtube/v3")
                .messageConverters(converters -> converters.add(converter))
                .build();
    }

    // 하루 검색 횟수를 아끼도록 저장한 결과부터 확인. 장애는 예외로 전달되어 저장하지 않음.
    // 외부 호출 동안 DB 연결을 잡지 않도록 트랜잭션으로 묶지 않음
    public String searchVideoId(String query, String clientIp) {
        if (apiKey == null || apiKey.isEmpty()) {
            return null;
        }

        String key = query.trim().toLowerCase(Locale.ROOT);
        LocalDateTime now = LocalDateTime.now(clock);
        Optional<StoredVideo> stored = videoRepository.find(key).filter(video -> isFresh(video, now));
        if (stored.isPresent()) {
            return stored.get().videoId();
        }

        // 하루 횟수를 다 쓴 것은 방문자 탓이 아니므로 IP 횟수를 세기 전에 거절
        if (clock.instant().isBefore(quotaPausedUntil)) {
            throw ExternalApiErrors.unavailable();
        }

        // 동시에 여러 번 부르는 요청도 막도록 결과를 기다리지 않고 부르기 전에 셈
        rateLimiter.consume(RateLimitRule.YOUTUBE_SEARCH_IP, clientIp);
        String videoId = requestVideoId(query);
        if (key.length() <= MAX_STORED_QUERY_LENGTH) {
            videoRepository.save(key, videoId, now);
        }
        return videoId;
    }

    public int purgeExpired() {
        return videoRepository.deleteSearchedBefore(LocalDateTime.now(clock).minus(RETENTION));
    }

    private static boolean isFresh(StoredVideo video, LocalDateTime now) {
        Duration retention = video.videoId() == null ? NOT_FOUND_RETENTION : RETENTION;
        return video.searchedAt().isAfter(now.minus(retention));
    }

    private String requestVideoId(String query) {
        Instant requestedAt = clock.instant();
        try {
            YoutubeSearchResponseDto response = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/search")
                            .queryParam("part", "snippet")
                            .queryParam("q", query)
                            .queryParam("type", "video")
                            .queryParam("maxResults", 1)
                            .queryParam("key", apiKey)
                            .build())
                    .retrieve()
                    .body(YoutubeSearchResponseDto.class);

            if (response != null && response.getItems() != null && !response.getItems().isEmpty()
                    && response.getItems().get(0).getId() != null) {
                return response.getItems().get(0).getId().getVideoId();
            }
        } catch (RestClientException e) {
            if (isDailyQuotaExceeded(e)) {
                pauseUntilQuotaReset(requestedAt);
            }
            throw ExternalApiErrors.toBusinessException(SERVICE_NAME, e);
        }

        return null;
    }

    // 403 quotaExceeded 또는 429 "... limit 'Search Queries per day'"로 옴. 곧 풀리는 분당 한도와 키 거절은 제외
    private static boolean isDailyQuotaExceeded(RestClientException exception) {
        if (!(exception instanceof RestClientResponseException response)) {
            return false;
        }
        String body = response.getResponseBodyAsString();
        return body.contains("quotaExceeded") || body.contains("per day");
    }

    // 답을 받은 시각으로 계산하면 초기화 직전에 보낸 검색이 다음 하루까지 멈추므로 보낸 시각 기준
    private void pauseUntilQuotaReset(Instant requestedAt) {
        LocalDate quotaDay = LocalDate.ofInstant(requestedAt, QUOTA_ZONE);
        Instant startedAt = quotaDay.atStartOfDay(QUOTA_ZONE).toInstant();
        boolean justReset = requestedAt.isBefore(startedAt.plus(RESET_DELAY));
        quotaPausedUntil = justReset
                ? requestedAt.plus(RESET_RECHECK)
                : quotaDay.plusDays(1).atStartOfDay(QUOTA_ZONE).toInstant();
        log.warn("YouTube 하루 검색 한도 소진. {}까지 새 검색 중단",
                LocalDateTime.ofInstant(quotaPausedUntil, clock.getZone()));
    }

    // 간단한 파싱을 위한 내부 DTO 클래스들
    @JsonIgnoreProperties(ignoreUnknown = true)
    private static class YoutubeSearchResponseDto {
        private List<Item> items;

        public List<Item> getItems() {
            return items;
        }

        public void setItems(List<Item> items) {
            this.items = items;
        }

        @JsonIgnoreProperties(ignoreUnknown = true)
        public static class Item {
            private Id id;

            public Id getId() {
                return id;
            }

            public void setId(Id id) {
                this.id = id;
            }
        }

        @JsonIgnoreProperties(ignoreUnknown = true)
        public static class Id {
            private String videoId;

            public String getVideoId() {
                return videoId;
            }

            public void setVideoId(String videoId) {
                this.videoId = videoId;
            }
        }
    }
}
