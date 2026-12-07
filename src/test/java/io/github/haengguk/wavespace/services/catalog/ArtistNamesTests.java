package io.github.haengguk.wavespace.services.catalog;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ArtistNamesTests {

    @Test
    void 대소문자_공백_문장부호를_무시한다() {
        assertThat(ArtistNames.normalize("Silica Gel")).isEqualTo("silicagel");
        assertThat(ArtistNames.normalize("ILL-IT")).isEqualTo("illit");
        assertThat(ArtistNames.normalize("I'll-It")).isEqualTo("illit");
        assertThat(ArtistNames.normalize("장기하와 얼굴들")).isEqualTo("장기하와얼굴들");
        assertThat(ArtistNames.normalize("Hoppipolla · 호피폴라")).isEqualTo("hoppipolla호피폴라");
    }

    @Test
    void 전각_문자와_호환_문자를_같은_글자로_본다() {
        assertThat(ArtistNames.normalize("ＢＴＳ")).isEqualTo("bts");
        assertThat(ArtistNames.normalize("Ｓｉｌｉｃａ　Ｇｅｌ")).isEqualTo("silicagel");
    }

    @Test
    void 숫자와_한자는_남긴다() {
        assertThat(ArtistNames.normalize("10cm")).isEqualTo("10cm");
        assertThat(ArtistNames.normalize("防彈少年團")).isEqualTo("防彈少年團");
    }

    @Test
    void 비었거나_문장부호뿐이면_빈_문자열이다() {
        assertThat(ArtistNames.normalize(null)).isEmpty();
        assertThat(ArtistNames.normalize(" - · ")).isEmpty();
    }
}
