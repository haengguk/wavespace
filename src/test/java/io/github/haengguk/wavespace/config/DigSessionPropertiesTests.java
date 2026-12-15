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

    private DigSessionProperties bind(Map<String, String> values) {
        return new Binder(new MapConfigurationPropertySource(values))
                .bindOrCreate("app.dig.session", DigSessionProperties.class);
    }
}
