package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.services.catalog.ThrottledCaller;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties({CatalogSyncProperties.class, ReleaseSyncProperties.class,
        WikimediaProperties.class, MusicBrainzProperties.class, FanartProperties.class,
        ArtistMediaProperties.class, ListenBrainzProperties.class, DigPoolProperties.class,
        CatalogExpandProperties.class})
public class CatalogConfig {

    public static final String CHART_FEED_CALLER = "chartFeedCaller";
    public static final String ITUNES_BATCH_CALLER = "itunesBatchCaller";
    public static final String WIKIMEDIA_CALLER = "wikimediaCaller";
    public static final String MUSICBRAINZ_CALLER = "musicBrainzCaller";
    public static final String FANART_CALLER = "fanartCaller";
    public static final String LISTENBRAINZ_CALLER = "listenBrainzCaller";

    @Bean(CHART_FEED_CALLER)
    public ThrottledCaller chartFeedCaller(CatalogSyncProperties properties) {
        return caller("Apple 차트 피드", properties);
    }

    @Bean(ITUNES_BATCH_CALLER)
    public ThrottledCaller itunesBatchCaller(CatalogSyncProperties properties) {
        return caller("iTunes 배치", properties);
    }

    @Bean(WIKIMEDIA_CALLER)
    public ThrottledCaller wikimediaCaller(WikimediaProperties properties) {
        return new ThrottledCaller("위키미디어", properties.minInterval(), properties.baseBackoff(),
                properties.maxRetries(), properties.maxWait());
    }

    @Bean(MUSICBRAINZ_CALLER)
    public ThrottledCaller musicBrainzCaller(MusicBrainzProperties properties) {
        return new ThrottledCaller("MusicBrainz", properties.minInterval(), properties.baseBackoff(),
                properties.maxRetries(), properties.maxWait());
    }

    @Bean(LISTENBRAINZ_CALLER)
    public ThrottledCaller listenBrainzCaller(ListenBrainzProperties properties) {
        return new ThrottledCaller("ListenBrainz", properties.minInterval(), properties.baseBackoff(),
                properties.maxRetries(), properties.maxWait());
    }

    @Bean(FANART_CALLER)
    public ThrottledCaller fanartCaller(FanartProperties properties) {
        return new ThrottledCaller("Fanart.tv", properties.minInterval(), properties.baseBackoff(),
                properties.maxRetries(), properties.maxWait());
    }

    private ThrottledCaller caller(String name, CatalogSyncProperties properties) {
        return new ThrottledCaller(name, properties.minInterval(), properties.baseBackoff(),
                properties.maxRetries(), properties.maxWait());
    }
}
