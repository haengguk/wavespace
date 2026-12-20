package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.repositories.DigCandidateRepository.GenreCount;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SeedGenresTests {

    @Test
    void 뚜렷한_장르의_곡이_넉넉하면_K_Pop과_사운드트랙으로는_찾지_않는다() {
        SeedGenres rapper = genres(new GenreCount("K-Pop", 16), new GenreCount("Hip-Hop", 2),
                new GenreCount("Hip-Hop/Rap", 2), new GenreCount("R&B/Soul", 2), new GenreCount("Alternative Rap", 1),
                new GenreCount("Korean Hip-Hop", 1), new GenreCount("Dance", 1));
        SeedGenres band = genres(new GenreCount("Indie Rock", 6), new GenreCount("K-Pop", 3),
                new GenreCount("Soundtrack", 3), new GenreCount("Korean Rock", 2));

        // 이름이 갈라진 힙합을 더해 가장 많은 갈래로 보고, 한 곡뿐인 댄스는 제외
        assertThat(rapper.exactNames()).containsExactly("hip-hop", "hip-hop/rap", "alternative rap", "korean hip-hop",
                "r&b/soul");
        assertThat(rapper.main().exactNames()).containsExactly("hip-hop", "hip-hop/rap", "alternative rap",
                "korean hip-hop");
        assertThat(band.exactNames()).containsExactly("indie rock", "korean rock");
    }

    @ParameterizedTest
    @CsvSource({"K-Pop,6,Hip-Hop,2,true", "K-Pop,5,Hip-Hop,2,false", "K-Pop,8,Pop,8,true", "K-Pop,4,Soundtrack,4,true",
            "K-Pop,3,Trot,3,false"})
    void 뚜렷한_장르의_곡이_4분의_1을_넘을_때만_K_Pop을_뺀다(String first, int firstSongs, String second,
            int secondSongs, boolean keepsKpop) {
        SeedGenres genres = genres(new GenreCount(first, firstSongs), new GenreCount(second, secondSongs));

        assertThat(genres.exactNames().contains("k-pop")).isEqualTo(keepsKpop);
    }

    @Test
    void 정확한_이름과_같은_묶음의_이름을_나눠_돌려준다() {
        SeedGenres genres = genres(new GenreCount("Indie Rock", 21), new GenreCount("Pop", 4));

        assertThat(genres.exactNames()).containsExactly("indie rock");
        assertThat(genres.groupNames()).contains("indie rock", "alternative", "korean indie").doesNotContain("pop");
    }

    @Test
    void 우리_장르에_없는_이름도_곡이_많으면_그_이름으로_찾는다() {
        SeedGenres genres = genres(new GenreCount("Blues", 9), new GenreCount("Rock", 1));

        assertThat(genres.exactNames()).containsExactly("blues");
        assertThat(genres.groupNames()).containsExactly("blues");
        assertThat(genres().families()).isEmpty();
        assertThat(genres().main().groupNames()).isEmpty();
    }

    @Test
    void 주요_갈래가_겹치면_같은_장르이고_록과_얼터너티브는_한_갈래로_본다() {
        SeedGenres rapper = genres(new GenreCount("K-Pop", 5), new GenreCount("Korean Hip-Hop", 4));
        SeedGenres idol = genres(new GenreCount("K-Pop", 10), new GenreCount("R&B/Soul", 1));

        assertThat(rapper.overlaps(idol)).isFalse();
        assertThat(rapper.overlaps(genres(new GenreCount("Rap", 3)))).isTrue();
        assertThat(genres(new GenreCount("Korean Rock", 3)).overlaps(genres(new GenreCount("Alternative", 3))))
                .isTrue();
        assertThat(rapper.overlaps(genres())).isTrue();
        assertThat(genres().overlaps(idol)).isTrue();
    }

    private static SeedGenres genres(GenreCount... genres) {
        return SeedGenres.of(List.of(genres));
    }
}
