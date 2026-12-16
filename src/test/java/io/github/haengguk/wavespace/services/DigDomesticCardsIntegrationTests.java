package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.DigCardDto;
import io.github.haengguk.wavespace.dto.DigReasonDto.LabelRef;
import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.DigFamiliarity;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.services.DigCandidateFinder.DigContext;
import io.github.haengguk.wavespace.services.DigCandidateFinder.Seed;
import io.github.haengguk.wavespace.services.DigSessionService.Pick;
import io.github.haengguk.wavespace.support.DigFixture;
import io.github.haengguk.wavespace.support.DigFixture.TestArtist;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

// 국내 시드 몫을 실제 PostgreSQL에서 확인. 해외 아티스트는 영문 이름에 이름 없는 장르라 국내 판정과 같은 장르에 걸리지 않음
class DigDomesticCardsIntegrationTests extends DigCardsTestBase {

    private static final String FOLK = AppleSubgenre.KOREAN_FOLK_POP.getItunesName();
    private static final String TROT = AppleSubgenre.TROT.getItunesName();
    private static final String KOREAN_ROCK = AppleSubgenre.KOREAN_ROCK.getItunesName();

    @BeforeEach
    void setUp() {
        fixture.clearGenres(List.of(FOLK, TROT, KOREAN_ROCK));
    }

    @ParameterizedTest
    @CsvSource({"0,12,0", "1,12,1", "2,12,2", "10,12,2", "10,6,1", "2,20,2", "10,20,3"})
    void 국내_시드_수와_판의_장수에_맞춰_국내_몫을_채운다(int domesticSeeds, int size, int expected) {
        long me = fixture.user("domestic-count");
        for (int index = 1; index <= 10; index++) {
            TestArtist seed = fixture.artist("Seed " + index, index <= domesticSeeds ? FOLK : DigFixture.UNNAMED_GENRE);
            fixture.similar(seed, 2);
            fixture.rate(me, seed, index);
        }
        for (int index = 0; index < 8; index++) {
            fixture.artist("Folk " + index, FOLK);
        }

        List<DigCardDto> cards = service(2, false).getTasteSession(me, size).cards();

        assertThat(cards).hasSize(size);
        assertThat(cards).filteredOn(card -> card.source() == DigSource.GENRE_CATALOG).hasSize(expected)
                .allSatisfy(card -> {
                    assertThat(card.song().genre()).isEqualTo(FOLK);
                    assertThat(card.reason().seedKind()).isEqualTo(DigSeedKind.RATING);
                    assertThat(card.reason().rating()).isEqualByComparingTo("4.5");
                });
        assertThat(cards).filteredOn(card -> card.source() != DigSource.GENRE_CATALOG)
                .allMatch(card -> card.source() == DigSource.SIMILAR_ARTIST);
    }

    @Test
    void 이어진_아티스트가_없는_담은_국내_아티스트도_시드가_되어_담기_쪽_두_장을_채운다() {
        long me = fixture.user("domestic-saved");
        ratedForeignSeeds(me, 10);
        TestArtist byLabel = fixture.artist("Label Seed", DigFixture.UNNAMED_GENRE);
        String labelName = "작은 레이블 " + byLabel.id();
        fixture.label(byLabel, "LABEL", labelName);
        fixture.save(me, byLabel, 1);
        TestArtist mate = fixture.artist("Label Mate", DigFixture.UNNAMED_GENRE);
        fixture.label(mate, "LABEL", labelName);
        TestArtist byGenre = fixture.artist("Genre Seed", FOLK);
        fixture.save(me, byGenre, 2);
        TestArtist folk = fixture.artist("Folk", FOLK);

        Map<Long, DigCardDto> cards = byArtist(service(2, false).getTasteSession(me, 12).cards());

        DigCardDto labelCard = cards.get(mate.itunesId());
        assertThat(labelCard.source()).isEqualTo(DigSource.LABEL_MATE);
        assertThat(labelCard.reason().seedArtist().name()).isEqualTo("Label Seed");
        assertThat(labelCard.reason().seedKind()).isEqualTo(DigSeedKind.DIG_SAVE);
        assertThat(labelCard.reason().rating()).isNull();
        assertThat(labelCard.reason().label()).isEqualTo(new LabelRef(labelName, "LABEL"));
        DigCardDto genreCard = cards.get(folk.itunesId());
        assertThat(genreCard.source()).isEqualTo(DigSource.GENRE_CATALOG);
        assertThat(genreCard.reason().seedArtist().name()).isEqualTo("Genre Seed");
        assertThat(genreCard.reason().seedKind()).isEqualTo(DigSeedKind.DIG_SAVE);
        assertThat(genreCard.reason().genreLabel()).isNotBlank();
        // 담은 시드의 카드는 이 두 장이 전부이고, 담기 쪽 최소 장수를 이미 채웠으므로 나머지는 평가 쪽
        assertThat(cards.values()).filteredOn(card -> card.reason().seedKind() == DigSeedKind.DIG_SAVE).hasSize(2);
    }

    @Test
    void 낼_국내_곡이_없거나_해외인_담은_아티스트는_시드_자리를_차지하지_않는다() {
        long me = fixture.user("domestic-unusable");
        // 같은 장르의 곡이 아는 아티스트, 해외 아티스트, 이미 넘긴 곡뿐인 국내 아티스트
        TestArtist noSongs = fixture.artist("No Songs Left", FOLK);
        fixture.save(me, noSongs, 1);
        TestArtist known = fixture.artist("Known Folk", FOLK);
        fixture.rate(me, known.songId(), 4, 3);
        TestArtist skipped = fixture.artist("Skipped Folk", FOLK);
        fixture.judge(me, skipped.songId(), "SKIP", 2);
        // 같은 레이블이지만 국내로 볼 근거가 없는 아티스트
        TestArtist foreign = fixture.artist("Foreign Seed", DigFixture.UNNAMED_GENRE);
        fixture.label(foreign, "LABEL", "Small Records " + foreign.id());
        fixture.save(me, foreign, 2);
        fixture.label(fixture.artist("Foreign Mate", DigFixture.UNNAMED_GENRE), "LABEL",
                "Small Records " + foreign.id());

        assertThat(seeds(me, 2)).isEmpty();

        fixture.artist("New Folk", FOLK);

        assertThat(seeds(me, 2)).extracting(Seed::artistId).containsExactly(noSongs.id());
        // 국내 몫을 끄면 카드로 낼 자리가 없어 시드로도 쓰지 않음
        assertThat(seeds(me, 0)).isEmpty();
    }

    @Test
    void 같은_레이블과_같은_장르에서도_아는_아티스트는_내지_않는다() {
        long me = fixture.user("domestic-known");
        TestArtist seed = fixture.artist("Seed", FOLK);
        String labelName = "작은 레이블 " + seed.id();
        fixture.label(seed, "LABEL", labelName);
        fixture.rate(me, seed, 1);
        TestArtist knownMate = fixture.artist("Known Mate", DigFixture.UNNAMED_GENRE);
        fixture.label(knownMate, "LABEL", labelName);
        fixture.rate(me, fixture.song(knownMate.itunesId(), DigFixture.UNNAMED_GENRE), 4, 3);
        TestArtist knownFolk = fixture.artist("Known Folk", FOLK);
        fixture.rate(me, fixture.song(knownFolk.itunesId(), FOLK), 4, 3);

        assertThat(service(2, false).getTasteSession(me, 12).cards())
                .noneMatch(card -> card.source() == DigSource.LABEL_MATE || card.source() == DigSource.GENRE_CATALOG);

        TestArtist newFolk = fixture.artist("New Folk", FOLK);

        assertThat(byArtist(service(2, false).getTasteSession(me, 12).cards())).containsKey(newFolk.itunesId())
                .doesNotContainKeys(knownMate.itunesId(), knownFolk.itunesId());
    }

    @Test
    void 국내_몫의_카드를_판단하면_출처와_시드와_시드_종류가_저장된다() {
        long me = fixture.user("domestic-feedback");
        TestArtist saved = fixture.artist("Saved Seed", DigFixture.UNNAMED_GENRE);
        String labelName = "작은 레이블 " + saved.id();
        fixture.label(saved, "LABEL", labelName);
        fixture.save(me, saved, 1);
        TestArtist mate = fixture.artist("Label Mate", DigFixture.UNNAMED_GENRE);
        fixture.label(mate, "LABEL", labelName);
        TestArtist rated = fixture.artist("Rated Seed", FOLK);
        fixture.rate(me, rated, 1);
        TestArtist folk = fixture.artist("Folk", FOLK);
        Map<Long, DigCardDto> cards = byArtist(service(2, false).getTasteSession(me, 12).cards());

        judge(me, cards.get(mate.itunesId()));
        judge(me, cards.get(folk.itunesId()));

        assertThat(origin(me, mate)).containsEntry("source", "LABEL_MATE").containsEntry("seed_kind", "DIG_SAVE")
                .containsEntry("seed_artist_id", saved.id());
        assertThat(origin(me, folk)).containsEntry("source", "GENRE_CATALOG").containsEntry("seed_kind", "RATING")
                .containsEntry("seed_artist_id", rated.id());
    }

    @Test
    void 장르를_고른_판은_국내_몫도_그_장르로_거르고_친숙한_곡에는_국내_몫이_없다() {
        long me = fixture.user("domestic-pick");
        TestArtist seed = fixture.artist("Seed", "Korean Hip-Hop");
        // 시드에 힙합과 포크가 함께 있어 장르를 고르지 않으면 둘 다 나올 수 있음
        fixture.song(seed.itunesId(), FOLK);
        String labelName = "작은 레이블 " + seed.id();
        fixture.label(seed, "LABEL", labelName);
        fixture.rate(me, seed, 1);
        TestArtist folkMate = fixture.artist("Folk Mate", FOLK);
        fixture.label(folkMate, "LABEL", labelName);
        TestArtist rapMate = fixture.artist("Rap Mate", "Hip-Hop/Rap");
        fixture.label(rapMate, "LABEL", labelName);

        List<DigCardDto> picked = service(2, false).getPickSession(me, PreferredGenre.HIPHOP, DigFamiliarity.NEW, 12).cards();
        List<DigCardDto> all = service(2, false).getPickSession(me, null, DigFamiliarity.NEW, 12).cards();
        List<DigCardDto> familiar = service(2, false).getPickSession(me, null, DigFamiliarity.FAMILIAR, 12).cards();

        assertThat(byArtist(picked)).containsKey(rapMate.itunesId()).doesNotContainKey(folkMate.itunesId());
        assertThat(byArtist(picked).get(rapMate.itunesId()).source()).isEqualTo(DigSource.LABEL_MATE);
        assertThat(all).filteredOn(card -> card.source() == DigSource.LABEL_MATE).hasSize(1);
        assertThat(familiar).noneMatch(card -> card.reason().seedKind() != null
                && card.source() != DigSource.KNOWN_ARTIST);
    }

    @Test
    void 록을_고른_판의_국내_몫에는_한국_록도_들어간다() {
        long byLabel = fixture.user("domestic-pick-label");
        TestArtist labelSeed = fixture.artist("Label Seed", KOREAN_ROCK);
        String labelName = "작은 레이블 " + labelSeed.id();
        fixture.label(labelSeed, "LABEL", labelName);
        fixture.rate(byLabel, labelSeed, 1);
        TestArtist mate = fixture.artist("Rock Mate", KOREAN_ROCK);
        fixture.label(mate, "LABEL", labelName);
        long byGenre = fixture.user("domestic-pick-genre");
        fixture.rate(byGenre, fixture.artist("Genre Seed", KOREAN_ROCK), 1);

        DigCardDto labelCard = byArtist(pick(byLabel, PreferredGenre.ROCK)).get(mate.itunesId());
        List<DigCardDto> genreCards = pick(byGenre, PreferredGenre.ROCK).stream()
                .filter(card -> KOREAN_ROCK.equals(card.song().genre())).toList();

        assertThat(labelCard.source()).isEqualTo(DigSource.LABEL_MATE);
        assertThat(genreCards).singleElement().satisfies(card -> {
            assertThat(card.source()).isEqualTo(DigSource.GENRE_CATALOG);
            assertThat(card.reason().genreLabel()).isEqualTo("한국 록");
        });
        assertThat(pick(byGenre, PreferredGenre.JAZZ)).noneMatch(card -> KOREAN_ROCK.equals(card.song().genre()));
    }

    private List<DigCardDto> pick(long userId, PreferredGenre genre) {
        return service(2, false).getPickSession(userId, genre, DigFamiliarity.NEW, 12).cards();
    }

    @Test
    void 주간_디깅에도_국내_몫이_들어간다() {
        long me = fixture.user("domestic-weekly");
        ratedForeignSeeds(me, 8);
        for (int index = 1; index <= 2; index++) {
            fixture.save(me, fixture.artist("Folk Seed " + index, FOLK), index);
            fixture.artist("Folk " + index, FOLK);
        }

        List<Pick> picks = service(2, false).pickWeekly(me, LocalDate.now(clock), Set.of(), 15);

        assertThat(picks).hasSize(15);
        assertThat(picks).filteredOn(pick -> pick.source() == DigSource.GENRE_CATALOG).hasSize(2)
                .allMatch(pick -> pick.reason().seedKind() == DigSeedKind.DIG_SAVE);
    }

    @Test
    void 국내_몫이_0이면_같은_레이블과_같은_장르_카드가_나오지_않는다() {
        long me = fixture.user("domestic-off");
        for (int index = 1; index <= 3; index++) {
            TestArtist seed = fixture.artist("Folk Seed " + index, FOLK);
            fixture.similar(seed, 5);
            fixture.rate(me, seed, index);
            fixture.artist("Folk " + index, FOLK);
        }

        assertThat(service(0, false).getTasteSession(me, 12).cards()).hasSize(12)
                .allMatch(card -> card.source() == DigSource.SIMILAR_ARTIST);
    }

    // 장르 이름만으로 국내를 가리는 기준이 하위 장르 목록의 한국 장르와 어긋나지 않는지
    @ParameterizedTest
    @EnumSource(AppleSubgenre.class)
    void 곡의_장르로_보는_국내_판정은_하위_장르_목록의_한국_장르와_같다(AppleSubgenre subgenre) {
        TestArtist korean = fixture.artist("By Korean Store Name", subgenre.getKoreanItunesName());
        TestArtist english = fixture.artist("By Us Store Name", subgenre.getItunesName());

        Set<Long> domestic = repository.findDomesticItunesArtistIds(
                List.of(korean.itunesId(), english.itunesId()), List.of());

        assertThat(domestic).hasSize(subgenre.isKorean() ? 2 : 0);
    }

    private void ratedForeignSeeds(long userId, int count) {
        for (int index = 1; index <= count; index++) {
            TestArtist seed = fixture.artist("Foreign Seed " + index, DigFixture.UNNAMED_GENRE);
            fixture.similar(seed, 5);
            fixture.rate(userId, seed, index);
        }
    }

    private List<Seed> seeds(long userId, int domesticCards) {
        return finder(properties(domesticCards, true), clock).seeds(new DigContext(userId, LocalDateTime.now(clock))).forSimilar()
                .stream().filter(seed -> seed.kind() == DigSeedKind.DIG_SAVE).toList();
    }
}
