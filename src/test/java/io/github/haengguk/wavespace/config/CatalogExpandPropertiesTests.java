package io.github.haengguk.wavespace.config;

import io.github.haengguk.wavespace.models.PreferredGenre;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.context.properties.bind.BindException;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import java.time.Duration;
import java.time.LocalTime;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CatalogExpandPropertiesTests {

    private static final String PREFIX = "app.catalog.expand";

    @Test
    void 기본값은_꺼짐이고_새벽_두시에_시작해_두시_오십분에_멈춘다() {
        CatalogExpandProperties properties = bind(Map.of());

        assertThat(properties.enabled()).isFalse();
        assertThat(properties.cron()).isEqualTo("0 0 2 * * *");
        assertThat(properties.stopAt()).isEqualTo(LocalTime.of(2, 50));
        assertThat(properties.maxDuration()).isEqualTo(Duration.ofMinutes(50));
        assertThat(properties.artistsPerRun()).isEqualTo(300);
        assertThat(properties.domesticPerRun()).isEqualTo(90);
        assertThat(properties.similarPerRun()).isEqualTo(100);
        assertThat(properties.maxArtists()).isEqualTo(5000);
        assertThat(properties.similarMinMentions()).isEqualTo(3);
        assertThat(properties.boostedGenres()).containsExactly(PreferredGenre.JAZZ, PreferredGenre.ELECTRONIC,
                PreferredGenre.ROCK, PreferredGenre.POP);
        assertThat(bind(Map.of("boosted-genres", "")).boostedGenres()).isEmpty();
        assertThat(bind(Map.of("boosted-genres", "jazz, FOLK, JAZZ")).boostedGenres())
                .containsExactly(PreferredGenre.JAZZ, PreferredGenre.FOLK);
        assertThat(properties.feedsPerRun()).isEqualTo(30);
        assertThat(properties.allowedArtistIds()).isEmpty();
        // 환경 변수를 비워 두면 빈 문자열로 들어옴
        assertThat(bind(Map.of("allowed-artist-ids", "")).allowedArtistIds()).isEmpty();
        assertThat(bind(Map.of("allowed-artist-ids", "11, 22")).allowedArtistIds()).containsExactly(11L, 22L);
    }

    @ParameterizedTest
    @CsvSource({"feeds-per-run,-1", "allowed-artist-ids,0", "cron,매일", "max-duration,0s", "max-duration,-5m",
            "artists-per-run,-1", "domestic-per-run,-1", "domestic-per-run,301", "similar-per-run,-1",
            "max-artists,0", "max-artists,10001", "similar-min-mentions,-1"})
    void 잘못된_값이면_시작하지_않는다(String name, String value) {
        assertThatThrownBy(() -> bind(Map.of(name, value))).rootCause().hasMessageContaining(name);
    }

    @Test
    void 대표곡_수집만_0으로_끌_수_있고_시각이_아닌_값은_받지_않는다() {
        assertThat(bind(Map.of("artists-per-run", "0")).artistsPerRun()).isZero();
        assertThatThrownBy(() -> bind(Map.of("stop-at", "25:00"))).isInstanceOf(BindException.class);
    }

    private CatalogExpandProperties bind(Map<String, String> values) {
        Map<String, String> prefixed = new HashMap<>();
        values.forEach((name, value) -> prefixed.put(PREFIX + "." + name, value));
        return new Binder(new MapConfigurationPropertySource(prefixed))
                .bindOrCreate(PREFIX, CatalogExpandProperties.class);
    }
}
