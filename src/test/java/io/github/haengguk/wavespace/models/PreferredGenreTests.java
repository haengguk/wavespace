package io.github.haengguk.wavespace.models;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.assertj.core.api.Assertions.assertThat;

class PreferredGenreTests {

    @Test
    void 발라드를_뺀_열두_장르를_고를_수_있고_J팝은_K팝_다음이다() {
        assertThat(PreferredGenre.selectable()).hasSize(12).doesNotContain(PreferredGenre.BALLAD)
                .startsWith(PreferredGenre.KPOP, PreferredGenre.JPOP);
    }

    @ParameterizedTest
    @ValueSource(strings = {"Anime", "Enka"})
    void 애니메이션과_엔카는_J팝으로_묶지_않고_원래_이름으로_보인다(String genre) {
        assertThat(PreferredGenre.labelOf("j-pop")).isEqualTo("J-Pop");
        assertThat(PreferredGenre.labelOf(genre)).isEqualTo(genre);
    }
}
