package io.github.haengguk.wavespace.services;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import io.github.haengguk.wavespace.config.CacheConfig;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.Collections;
import java.util.List;

@Service
public class YoutubeService {

    private static final String SERVICE_NAME = "YouTube";

    private final RestClient restClient;
    private final String apiKey;

    public YoutubeService(RestClient.Builder builder, @Value("${youtube.api.key:}") String apiKey) {
        this.apiKey = apiKey;
        MappingJackson2HttpMessageConverter converter = new MappingJackson2HttpMessageConverter();
        converter.setSupportedMediaTypes(Collections.singletonList(MediaType.APPLICATION_JSON));

        this.restClient = builder
                .baseUrl("https://www.googleapis.com/youtube/v3")
                .messageConverters(converters -> converters.add(converter))
                .build();
    }

    // 영상을 찾은 결과만 캐시한다. 장애는 예외로 전달되어 캐시되지 않는다.
    @Cacheable(cacheNames = CacheConfig.YOUTUBE_VIDEO, key = "#query.trim().toLowerCase()",
            unless = "#result == null")
    public String searchVideoId(String query) {
        if (apiKey == null || apiKey.isEmpty()) {
            return null;
        }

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
            throw ExternalApiErrors.toBusinessException(SERVICE_NAME, e);
        }

        return null;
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
