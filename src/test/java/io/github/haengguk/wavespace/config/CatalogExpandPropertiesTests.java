package io.github.haengguk.wavespace.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CatalogExpandPropertiesTests {

    private static final String PREFIX = "app.catalog.expand";

    @Test
    void 기본값은_피드_30개이고_허용_목록은_비어_있다() {
        CatalogExpandProperties properties = bind(Map.of());

        assertThat(properties.feedsPerRun()).isEqualTo(30);
        assertThat(properties.allowedArtistIds()).isEmpty();
        // 환경 변수를 비워 두면 빈 문자열로 들어옴
        assertThat(bind(Map.of("allowed-artist-ids", "")).allowedArtistIds()).isEmpty();
        assertThat(bind(Map.of("allowed-artist-ids", "11, 22")).allowedArtistIds()).containsExactly(11L, 22L);
    }

    @ParameterizedTest
    @CsvSource({"feeds-per-run,-1", "allowed-artist-ids,0"})
    void 잘못된_값이면_시작하지_않는다(String name, String value) {
        assertThatThrownBy(() -> bind(Map.of(name, value))).rootCause().hasMessageContaining(name);
    }

    private CatalogExpandProperties bind(Map<String, String> values) {
        Map<String, String> prefixed = new HashMap<>();
        values.forEach((name, value) -> prefixed.put(PREFIX + "." + name, value));
        return new Binder(new MapConfigurationPropertySource(prefixed))
                .bindOrCreate(PREFIX, CatalogExpandProperties.class);
    }
}
