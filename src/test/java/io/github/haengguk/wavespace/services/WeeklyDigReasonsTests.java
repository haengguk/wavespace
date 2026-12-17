package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.dto.DigReasonDto.ArtistRef;
import io.github.haengguk.wavespace.dto.DigReasonDto.LabelRef;
import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.SongRef;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.ItemRow;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.ItemStateRow;
import io.github.haengguk.wavespace.services.DigSessionService.Pick;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;

class WeeklyDigReasonsTests {

    private static final ArtistRef SEED = new ArtistRef("시드 가수", 500L);

    private final WeeklyDigReasons reasons = new WeeklyDigReasons();

    @ParameterizedTest
    @CsvSource(nullValues = "-", value = {
            "GENRE_CATALOG,   록,       ROCK, -",
            "GENRE_CATALOG,   한국 록,  -,    1249",
            "GENRE_CATALOG,   트로트,   -,    1261",
            "GENRE_CATALOG,   K-Pop,    KPOP, -",
            "GENRE_CATALOG,   J-Pop,    JPOP, -",
            "SUBGENRE_ARTIST, K-Pop,    -,    51",
            "SUBGENRE_ARTIST, J-Pop,    -,    27",
            "SUBGENRE_ARTIST, 펑크 록,  -,    1006",
            "GENRE_CATALOG,   없는 장르, -,   -"})
    void 장르_근거는_선호_장르_코드나_하위_장르_번호_하나로_저장한다(DigSource source, String label, String genre,
            Integer subgenreId) {
        ItemRow item = reasons.toItem(1, pick(source, DigReasonDto.ofSeedGenre(SEED, DigSeedKind.DIG_SAVE, null,
                label)));

        assertThat(item.genre()).isEqualTo(genre);
        assertThat(item.subgenreId()).isEqualTo(subgenreId);
    }

    @ParameterizedTest
    @EnumSource(AppleSubgenre.class)
    void 하위_장르_근거는_저장했다가_읽어도_같다(AppleSubgenre subgenre) {
        for (DigSource source : new DigSource[] {DigSource.SUBGENRE_ARTIST, DigSource.GENRE_CATALOG}) {
            DigReasonDto reason = DigReasonDto.ofSeedGenre(SEED, DigSeedKind.RATING, new BigDecimal("4.5"),
                    subgenre.getLabel());

            assertThat(reasons.toReason(stored(reasons.toItem(1, pick(source, reason)), SEED))).isEqualTo(reason);
        }
    }

    @ParameterizedTest
    @CsvSource({"LABEL,붕가붕가레코드", "DISTRIBUTOR,POCLANOS"})
    void 레이블_근거는_종류와_이름을_그대로_저장하고_시드가_지워지면_비운다(String kind, String name) {
        DigReasonDto reason = DigReasonDto.ofSeedLabel(SEED, DigSeedKind.LISTEN_LATER, null,
                new LabelRef(name, kind));

        ItemRow item = reasons.toItem(1, pick(DigSource.LABEL_MATE, reason));

        assertThat(item.labelKind()).isEqualTo(kind);
        assertThat(item.labelName()).isEqualTo(name);
        assertThat(reasons.toReason(stored(item, SEED))).isEqualTo(reason);
        assertThat(reasons.toReason(stored(item, null))).isEqualTo(DigReasonDto.ofGenre(null));
    }

    @Test
    void 시드가_지워져도_하위_장르는_남는다() {
        ItemRow item = reasons.toItem(1, pick(DigSource.SUBGENRE_ARTIST, DigReasonDto.ofSeedGenre(SEED,
                DigSeedKind.RATING, new BigDecimal("4.5"), "한국 인디")));

        assertThat(reasons.toReason(stored(item, null))).isEqualTo(DigReasonDto.ofGenre("한국 인디"));
    }

    private static Pick pick(DigSource source, DigReasonDto reason) {
        return new Pick(new SongRef(1L, "곡", "가수", 700L, null), source, reason);
    }

    private static ItemStateRow stored(ItemRow item, ArtistRef seed) {
        return new ItemStateRow(item.position(), item.songId(), item.source(), item.seedKind(), item.ratingHalf(),
                item.viaUserCount(), item.genre(), item.subgenreId(), item.labelKind(), item.labelName(),
                seed == null ? null : seed.name(), seed == null ? null : seed.itunesArtistId(), null, null, null, null,
                null, false, null);
    }
}
