package io.github.haengguk.wavespace.config;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CatalogSyncPropertiesTests {

    @Test
    void 재검증은_기본으로_200곡씩_10번까지_조회한다() {
        CatalogSyncProperties properties = bind(Map.of());

        assertThat(properties.revalidateBatchSize()).isEqualTo(200);
        assertThat(properties.revalidateMaxCalls()).isEqualTo(10);
        assertThat(bind(Map.of("revalidate-batch-size", "50")).revalidateBatchSize()).isEqualTo(50);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "201"})
    void 재검증_묶음이_범위를_벗어나면_시작하지_않는다(String value) {
        assertThatThrownBy(() -> bind(Map.of("revalidate-batch-size", value)))
                .rootCause().hasMessageContaining("revalidate-batch-size");
    }

    private CatalogSyncProperties bind(Map<String, String> values) {
        MapConfigurationPropertySource source = new MapConfigurationPropertySource();
        values.forEach((name, value) -> source.put("app.catalog.sync." + name, value));
        return new Binder(source).bindOrCreate("app.catalog.sync", CatalogSyncProperties.class);
    }
}
