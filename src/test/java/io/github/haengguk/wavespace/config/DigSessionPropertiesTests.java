package io.github.haengguk.wavespace.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DigSessionPropertiesTests {

    private static final String LIMIT = "app.dig.session.similar-link-limit";
    private static final String DOMESTIC = "app.dig.session.domestic-cards";

    @Test
    void 비슷한_아티스트는_기본으로_저장한_30명까지_쓴다() {
        assertThat(bind(Map.of()).similarLinkLimit()).isEqualTo(30);
        assertThat(bind(Map.of(LIMIT, "10")).similarLinkLimit()).isEqualTo(10);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "31"})
    void 저장한_범위를_벗어난_값이면_시작하지_않는다(String limit) {
        assertThatThrownBy(() -> bind(Map.of(LIMIT, limit))).rootCause().hasMessageContaining("similar-link-limit");
    }

    @Test
    void 국내_몫은_기본으로_두_장이고_0으로_끌_수_있으며_음수면_시작하지_않는다() {
        assertThat(bind(Map.of()).domesticCards()).isEqualTo(2);
        assertThat(bind(Map.of(DOMESTIC, "0")).domesticCards()).isZero();
        assertThatThrownBy(() -> bind(Map.of(DOMESTIC, "-1"))).rootCause().hasMessageContaining("domestic-cards");
    }

    @Test
    void 하위_장르_카드는_기본으로_켜져_있고_끌_수_있다() {
        assertThat(bind(Map.of()).subgenreEnabled()).isTrue();
        assertThat(bind(Map.of("app.dig.session.subgenre-enabled", "false")).subgenreEnabled()).isFalse();
    }

    private DigSessionProperties bind(Map<String, String> values) {
        return new Binder(new MapConfigurationPropertySource(values))
                .bindOrCreate("app.dig.session", DigSessionProperties.class);
    }
}
