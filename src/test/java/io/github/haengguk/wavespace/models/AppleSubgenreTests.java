package io.github.haengguk.wavespace.models;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.Arrays;

import static org.assertj.core.api.Assertions.assertThat;

class AppleSubgenreTests {

    // 저장한 근거는 ID로 이름을 되찾고, 화면 이름으로 ID를 되찾기도 함
    @Test
    void 장르_ID와_화면_이름은_겹치지_않는다() {
        assertThat(Arrays.stream(AppleSubgenre.values()).map(AppleSubgenre::getId)).doesNotHaveDuplicates();
        assertThat(Arrays.stream(AppleSubgenre.values()).map(AppleSubgenre::getLabel)).doesNotHaveDuplicates();
        for (AppleSubgenre subgenre : AppleSubgenre.values()) {
            assertThat(AppleSubgenre.findById(subgenre.getId())).contains(subgenre);
            assertThat(AppleSubgenre.findByLabel(subgenre.getLabel())).contains(subgenre);
        }
        assertThat(AppleSubgenre.findById(14)).isEmpty();
        assertThat(AppleSubgenre.findByLabel("록")).isEmpty();
        assertThat(AppleSubgenre.findByLabel(null)).isEmpty();
    }

    @Test
    void 선호_장르가_묶는_이름의_하위_장르는_그_선호_장르에_속한다() {
        for (AppleSubgenre subgenre : AppleSubgenre.values()) {
            for (PreferredGenre genre : PreferredGenre.values()) {
                if (genre.getItunesGenres().stream().anyMatch(subgenre.getItunesName()::equalsIgnoreCase)) {
                    assertThat(subgenre.getPreferredGenre()).as(subgenre.name()).isEqualTo(genre);
                }
            }
        }
    }

    @ParameterizedTest
    @CsvSource({"Korean Rock,KOREAN_ROCK", "한국 록,KOREAN_ROCK", "korean indie,KOREAN_INDIE", "인디 록,INDIE_ROCK",
            "Funk,FUNK", "Punk,PUNK", "K-Pop,K_POP", "J-Pop,J_POP", "공연장 록,ARENA_ROCK"})
    void 곡의_장르_이름은_두_스토어_표기로_하위_장르를_찾는다(String genre, AppleSubgenre expected) {
        assertThat(AppleSubgenre.findByItunesName(genre)).contains(expected);
    }

    @ParameterizedTest
    @ValueSource(strings = {"펑크", "Soundtrack", "OST", "Singer/Songwriter", "싱어송라이터", "Rock", "Alternative", ""})
    void 여러_하위_장르에_쓰이거나_상위_장르인_이름은_찾지_않는다(String genre) {
        assertThat(AppleSubgenre.findByItunesName(genre)).isEmpty();
        assertThat(AppleSubgenre.findByItunesName(null)).isEmpty();
    }

    @Test
    void 한국_장르만_국내로_본다() {
        assertThat(Arrays.stream(AppleSubgenre.values()).filter(AppleSubgenre::isKorean)
                .map(AppleSubgenre::getItunesName)).containsExactlyInAnyOrder("K-Pop", "Trot", "Korean", "Korean Rock",
                "Korean Indie", "Korean Hip-Hop", "Korean Folk-Pop", "Korean Classical", "Korean Trad Song");
    }
}
