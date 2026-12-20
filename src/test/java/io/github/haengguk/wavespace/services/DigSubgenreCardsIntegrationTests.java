package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.config.ClockConfig;
import io.github.haengguk.wavespace.dto.DigCardDto;
import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.DigFamiliarity;
import io.github.haengguk.wavespace.models.DigSeedKind;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.ChartRow;
import io.github.haengguk.wavespace.repositories.DigCandidateRepository.GenreSongFilter;
import io.github.haengguk.wavespace.services.DigSessionService.Pick;
import io.github.haengguk.wavespace.support.DigFixture;
import io.github.haengguk.wavespace.support.DigFixture.TestArtist;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

// 시드와 하위 장르가 같은 아티스트, 같은 장르 곡 고르기, 시즌 곡을 실제 PostgreSQL에서 확인
class DigSubgenreCardsIntegrationTests extends DigCardsTestBase {

    private static final String DISCO = AppleSubgenre.DISCO.getItunesName();
    private static final String J_POP = AppleSubgenre.J_POP.getItunesName();

    // 하위 장르는 다른 테스트가 쓰지 않아 통째로 비움
    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM artist_subgenres");
        fixture.clearGenres(List.of(DISCO, J_POP, "Trot", "트로트"));
    }

    @Test
    void 시드와_하위_장르가_같은_아티스트가_장르_인기곡보다_먼저_나오고_없으면_장르_인기곡이_나온다() {
        long me = fixture.user("subgenre-first");
        TestArtist seed = fixture.artist("Rated Seed", DigFixture.UNNAMED_GENRE);
        fixture.rate(me, seed, 1);
        fixture.preferredGenre(me, "JAZZ");
        List<TestArtist> top = IntStream.rangeClosed(1, 20).mapToObj(position -> {
            TestArtist artist = fixture.artist("Jazz Top", DigFixture.UNNAMED_GENRE);
            fixture.genreTop("JAZZ", artist.songId(), position);
            return artist;
        }).toList();

        assertThat(service(0, true).getTasteSession(me, 12).cards()).hasSize(12)
                .allMatch(card -> card.source() == DigSource.GENRE_TOP);

        fixture.subgenre(seed, AppleSubgenre.DISCO);
        List<TestArtist> disco = artists(3, AppleSubgenre.DISCO);
        Map<Long, DigCardDto> cards = byArtist(service(0, true).getTasteSession(me, 12).cards());

        assertThat(cards).hasSize(12);
        assertThat(disco).allSatisfy(artist -> {
            DigCardDto card = cards.get(artist.itunesId());
            assertThat(card.source()).isEqualTo(DigSource.SUBGENRE_ARTIST);
            assertThat(card.reason().genreLabel()).isEqualTo("디스코");
            assertThat(card.reason().seedArtist().name()).isEqualTo("Rated Seed");
            assertThat(card.reason().seedKind()).isEqualTo(DigSeedKind.RATING);
            assertThat(card.reason().rating()).isEqualByComparingTo("4.5");
        });
        assertThat(top).filteredOn(artist -> cards.containsKey(artist.itunesId())).hasSize(9);
        assertThat(service(0, false).getTasteSession(me, 12).cards())
                .allMatch(card -> card.source() == DigSource.GENRE_TOP);
    }

    @Test
    void 아는_아티스트와_낼_곡이_없는_아티스트와_등록_전_후보는_하위_장르가_같아도_나오지_않는다() {
        long me = fixture.user("subgenre-excluded");
        TestArtist seed = fixture.artist("Saved Seed", DigFixture.UNNAMED_GENRE);
        fixture.save(me, seed, 1);
        fixture.subgenre(seed, AppleSubgenre.DISCO);
        // 담은 시드는 이어진 아티스트에게 곡이 있어야 시드가 됨
        fixture.similar(seed, 1);
        TestArtist known = artists(1, AppleSubgenre.DISCO).get(0);
        fixture.rate(me, fixture.song(known.itunesId(), DISCO), 4, 3);
        TestArtist skipped = artists(1, AppleSubgenre.DISCO).get(0);
        fixture.judge(me, skipped.songId(), "SKIP", 2);
        jdbc.update("INSERT INTO artist_subgenres (itunes_artist_id, subgenre_id, origin) VALUES (?, ?, 'FEED')",
                seed.itunesId() + 1_000_000_000L, AppleSubgenre.DISCO.getId());

        assertThat(service(0, true).getTasteSession(me, 12).cards())
                .noneMatch(card -> card.source() == DigSource.SUBGENRE_ARTIST);

        TestArtist fresh = artists(1, AppleSubgenre.DISCO).get(0);
        DigCardDto card = byArtist(service(0, true).getTasteSession(me, 12).cards()).get(fresh.itunesId());

        assertThat(card.reason().seedKind()).isEqualTo(DigSeedKind.DIG_SAVE);
        judge(me, card);
        assertThat(origin(me, fresh)).containsEntry("source", "SUBGENRE_ARTIST").containsEntry("seed_kind", "DIG_SAVE")
                .containsEntry("seed_artist_id", seed.id());
    }

    @Test
    void 여러_하위_장르가_겹치면_앞선_시드의_좁은_장르를_근거로_쓴다() {
        long me = fixture.user("subgenre-reason");
        TestArtist saved = fixture.artist("Saved Seed", DigFixture.UNNAMED_GENRE);
        fixture.save(me, saved, 1);
        fixture.similar(saved, 1);
        fixture.subgenre(saved, AppleSubgenre.KOREAN_INDIE);
        TestArtist rated = fixture.artist("Rated Seed", DigFixture.UNNAMED_GENRE);
        fixture.rate(me, rated, 1);
        fixture.subgenre(rated, AppleSubgenre.K_POP);
        fixture.subgenre(rated, AppleSubgenre.KOREAN_INDIE);
        TestArtist both = artists(1, AppleSubgenre.K_POP).get(0);
        fixture.subgenre(both, AppleSubgenre.KOREAN_INDIE);

        DigCardDto card = byArtist(service(0, true).getTasteSession(me, 12).cards()).get(both.itunesId());

        assertThat(card.reason().seedArtist().name()).isEqualTo("Rated Seed");
        assertThat(card.reason().genreLabel()).isEqualTo("한국 인디");
    }

    @Test
    void 장르를_고르면_그_선호_장르의_하위_장르와_곡만_쓰고_친숙한_곡에는_쓰지_않는다() {
        long me = fixture.user("subgenre-pick");
        TestArtist seed = fixture.artist("Seed", DigFixture.UNNAMED_GENRE);
        fixture.rate(me, seed, 1);
        fixture.subgenre(seed, AppleSubgenre.DISCO);
        fixture.subgenre(seed, AppleSubgenre.INDIE_ROCK);
        TestArtist disco = artists(1, AppleSubgenre.DISCO).get(0);
        TestArtist indie = artists(1, AppleSubgenre.INDIE_ROCK).get(0);
        // 디스코 인기곡에 나왔지만 모아 둔 대표곡은 다른 장르뿐인 아티스트
        TestArtist offGenre = fixture.artist("Off Genre", "Pop");
        fixture.subgenre(offGenre, AppleSubgenre.DISCO);

        Map<Long, DigCardDto> rnb = byArtist(service(0, true)
                .getPickSession(me, PreferredGenre.RNB, DigFamiliarity.NEW, 12).cards());
        Map<Long, DigCardDto> all = byArtist(service(0, true)
                .getPickSession(me, null, DigFamiliarity.NEW, 12).cards());

        assertThat(rnb.get(disco.itunesId()).source()).isEqualTo(DigSource.SUBGENRE_ARTIST);
        assertThat(rnb).doesNotContainKeys(indie.itunesId(), offGenre.itunesId());
        assertThat(all).containsKeys(disco.itunesId(), indie.itunesId(), offGenre.itunesId());
        assertThat(service(0, true).getPickSession(me, null, DigFamiliarity.FAMILIAR, 12).cards())
                .noneMatch(card -> card.source() == DigSource.SUBGENRE_ARTIST);
    }

    @Test
    void J팝을_고르면_하위_장르가_J팝인_아티스트와_J팝_인기곡이_나오고_애니메이션_곡은_섞이지_않는다() {
        long me = fixture.user("jpop-pick");
        TestArtist seed = fixture.artist("Seed", J_POP);
        fixture.rate(me, seed, 1);
        fixture.subgenre(seed, AppleSubgenre.J_POP);
        long seedOther = fixture.song(seed.itunesId(), J_POP);
        fixture.digTrack(seed.id(), seedOther, 2);
        TestArtist sameSubgenre = artists(1, AppleSubgenre.J_POP).get(0);
        TestArtist top = fixture.artist("J-Pop Top", J_POP);
        fixture.genreTop("JPOP", top.songId(), 1);
        // J-Pop 인기곡에 나왔지만 모아 둔 대표곡은 애니메이션 장르뿐인 아티스트
        TestArtist anime = fixture.artist("Anime Artist", "Anime");
        fixture.subgenre(anime, AppleSubgenre.J_POP);

        Map<Long, DigCardDto> fresh = byArtist(service(0, true)
                .getPickSession(me, PreferredGenre.JPOP, DigFamiliarity.NEW, 12).cards());
        Map<Long, DigCardDto> familiar = byArtist(service(0, true)
                .getPickSession(me, PreferredGenre.JPOP, DigFamiliarity.FAMILIAR, 12).cards());

        assertThat(fresh).containsOnlyKeys(sameSubgenre.itunesId(), top.itunesId());
        assertThat(fresh.get(sameSubgenre.itunesId()).source()).isEqualTo(DigSource.SUBGENRE_ARTIST);
        assertThat(fresh.get(top.itunesId()).source()).isEqualTo(DigSource.GENRE_TOP);
        assertThat(fresh.values()).allMatch(card -> card.reason().genreLabel().equals("J-Pop"));
        assertThat(familiar.get(seed.itunesId()).source()).isEqualTo(DigSource.KNOWN_ARTIST);
        assertThat(familiar.get(seed.itunesId()).song().itunesTrackId()).isEqualTo(fixture.trackIdOf(seedOther));
        assertThat(familiar).doesNotContainKey(anime.itunesId());
    }

    @Test
    void J팝을_선호_장르로_고르면_J팝_인기곡과_차트_곡이_선호_장르_카드로_나온다() {
        long me = fixture.user("jpop-preferred");
        fixture.preferredGenre(me, "JPOP");
        TestArtist top = fixture.artist("J-Pop Top", J_POP);
        fixture.genreTop("JPOP", top.songId(), 1);
        TestArtist charted = fixture.artist("J-Pop Chart", J_POP);
        TestArtist offGenre = fixture.artist("Pop Chart", "Pop");
        chart(charted, 1);
        chart(offGenre, 2);

        Map<Long, DigCardDto> cards = byArtist(service(0, true).getTasteSession(me, 12).cards());

        assertThat(cards.get(top.itunesId()).source()).isEqualTo(DigSource.GENRE_TOP);
        assertThat(cards.get(top.itunesId()).reason().genreLabel()).isEqualTo("J-Pop");
        assertThat(cards.get(charted.itunesId()).source()).isEqualTo(DigSource.GENRE_CHART);
        assertThat(cards.get(charted.itunesId()).reason().genreLabel()).isEqualTo("J-Pop");
        assertThat(cards.get(offGenre.itunesId()).source()).isEqualTo(DigSource.CHART);
    }

    @Test
    void 주간_디깅의_장르_자리에도_하위_장르가_같은_아티스트가_들어간다() {
        long me = fixture.user("subgenre-weekly");
        TestArtist seed = fixture.artist("Seed", DigFixture.UNNAMED_GENRE);
        fixture.rate(me, seed, 1);
        fixture.subgenre(seed, AppleSubgenre.DISCO);
        artists(4, AppleSubgenre.DISCO);

        List<Pick> picks = service(0, true).pickWeekly(me, LocalDate.now(clock), Set.of(), 15);

        assertThat(picks).filteredOn(pick -> pick.source() == DigSource.SUBGENRE_ARTIST).hasSize(4);
    }

    @Test
    void 하위_장르마다_정한_수까지만_뽑고_날마다_다른_아티스트를_고른다() {
        long me = fixture.user("subgenre-sample");
        artists(30, AppleSubgenre.DISCO);
        artists(3, AppleSubgenre.INDIE_ROCK);
        LocalDateTime since = LocalDateTime.now().minusDays(90);
        List<Integer> ids = List.of(AppleSubgenre.DISCO.getId(), AppleSubgenre.INDIE_ROCK.getId());

        Map<Integer, List<Long>> today = repository.findSubgenreArtists(me, ids, Set.of(), since, "1:today", 10);
        Map<Integer, List<Long>> again = repository.findSubgenreArtists(me, ids, Set.of(), since, "1:today", 10);
        Map<Integer, List<Long>> tomorrow = repository.findSubgenreArtists(me, ids, Set.of(), since, "1:tomorrow", 10);

        assertThat(today.get(AppleSubgenre.DISCO.getId())).hasSize(10);
        assertThat(today.get(AppleSubgenre.INDIE_ROCK.getId())).hasSize(3);
        assertThat(again).isEqualTo(today);
        assertThat(Set.copyOf(tomorrow.get(AppleSubgenre.DISCO.getId())))
                .isNotEqualTo(Set.copyOf(today.get(AppleSubgenre.DISCO.getId())));
    }

    @Test
    void 같은_장르_곡의_절반은_평가_순이고_절반은_평가가_없어도_날마다_다른_아티스트의_대표곡이다() {
        long me = fixture.user("genre-fresh");
        // 평가가 있는 12곡 뒤에, 평가가 없는 아티스트 30명의 대표곡이 두 곡씩
        List<Long> rated = IntStream.rangeClosed(1, 12).mapToObj(index -> {
            long song = fixture.song(fixture.artist("Rated", DigFixture.UNNAMED_GENRE).itunesId(), DISCO);
            jdbc.update("UPDATE songs SET review_count = ? WHERE id = ?", 100 - index, song);
            return song;
        }).toList();
        artists(30, AppleSubgenre.DISCO).forEach(artist ->
                fixture.digTrack(artist.id(), fixture.song(artist.itunesId(), DISCO), 2));

        List<ChartRow> today = genreSongs(me, "1:today", 20);

        assertThat(today).hasSize(20);
        assertThat(songIds(today).subList(0, 10)).isEqualTo(rated.subList(0, 10));
        List<ChartRow> fresh = today.subList(10, 20);
        assertThat(songIds(fresh)).doesNotContainAnyElementsOf(rated);
        assertThat(fresh).extracting(row -> row.song().itunesArtistId()).doesNotHaveDuplicates();
        assertThat(genreSongs(me, "1:today", 20)).isEqualTo(today);
        assertThat(genreSongs(me, "1:tomorrow", 20)).isNotEqualTo(today);
        // 새 곡이 모자라면 평가 순이, 평가 순이 모자라면 새 곡이 채움
        assertThat(genreSongs(me, "1:today", 200)).hasSize(72);
        jdbc.update("DELETE FROM artist_dig_tracks WHERE song_id IN (SELECT id FROM songs WHERE genre = ?)", DISCO);
        assertThat(songIds(genreSongs(me, "1:today", 20))).hasSize(20).containsAll(rated);
    }

    @ParameterizedTest
    @CsvSource({"Trot,트로트", "트로트,트로트", "Disco,디스코", "Korean Rock,한국 록", "Rock,록", "Punk,펑크 록",
            "Worldwide,Worldwide"})
    void 같은_장르의_이름은_선호_장르와_하위_장르_이름표_순으로_한국어로_보인다(String itunesGenre, String label) {
        long me = fixture.user("genre-label");
        fixture.clearGenres(List.of(itunesGenre));
        TestArtist seed = fixture.artist("Seed", itunesGenre);
        fixture.artist("Same Genre", itunesGenre);

        assertThat(service(0, false).getSeedSession(me, seed.itunesId(), 12).cards())
                .filteredOn(card -> card.source() == DigSource.GENRE_CATALOG).isNotEmpty()
                .allMatch(card -> card.reason().genreLabel().equals(label));
    }

    @ParameterizedTest
    @ValueSource(strings = {"Holiday", "Christmas", "Christmas: Pop", "홀리데이", "크리스마스: 팝"})
    void 시즌_장르의_곡은_11월과_12월에만_후보가_된다(String genre) {
        long me = fixture.user("season");
        TestArtist seed = fixture.artist("Seed", DigFixture.UNNAMED_GENRE);
        fixture.rate(me, seed, 1);
        TestArtist carol = fixture.artist("Carol", genre);
        fixture.link(seed, carol, 1);
        TestArtist usual = fixture.artist("Usual", "Pop");
        fixture.link(seed, usual, 2);
        long unknownGenre = fixture.song(usual.itunesId(), null);
        fixture.digTrack(usual.id(), unknownGenre, 2);

        assertThat(candidates(me, LocalDate.of(2026, 10, 31), carol, usual))
                .containsExactlyInAnyOrder(usual.songId(), unknownGenre);
        assertThat(candidates(me, LocalDate.of(2027, 1, 1), carol, usual)).doesNotContain(carol.songId());
        assertThat(candidates(me, LocalDate.of(2026, 11, 1), carol, usual)).contains(carol.songId());
        assertThat(candidates(me, LocalDate.of(2026, 12, 31), carol, usual)).contains(carol.songId());
        assertThat(byArtist(service(0, false, at(LocalDate.of(2026, 10, 31))).getTasteSession(me, 12).cards()))
                .containsOnlyKeys(usual.itunesId());
        assertThat(byArtist(service(0, false, at(LocalDate.of(2026, 11, 1))).getTasteSession(me, 12).cards()))
                .containsOnlyKeys(usual.itunesId(), carol.itunesId());
    }

    private List<TestArtist> artists(int count, AppleSubgenre subgenre) {
        return IntStream.range(0, count).mapToObj(index -> {
            TestArtist artist = fixture.artist("Subgenre Artist", subgenre.getItunesName());
            fixture.subgenre(artist, subgenre);
            return artist;
        }).toList();
    }

    private void chart(TestArtist artist, int rank) {
        jdbc.update("""
                INSERT INTO chart_entries (country, chart_type, rank, song_id, fetched_at)
                VALUES ('KR', 'SONGS', ?, ?, LOCALTIMESTAMP)
                """, rank, artist.songId());
    }

    private List<ChartRow> genreSongs(long userId, String salt, int limit) {
        return repository.findGenreSongs(userId, new GenreSongFilter(List.of("disco"), null, null, null), LocalDateTime.now().minusDays(90), salt,
                limit);
    }

    private static List<Long> songIds(List<ChartRow> rows) {
        return rows.stream().map(row -> row.song().songId()).toList();
    }

    private List<Long> candidates(long userId, LocalDate today, TestArtist... artists) {
        return repository(at(today)).findDigTracks(List.of(artists).stream().map(TestArtist::id).toList(), userId,
                        today.atStartOfDay().minusDays(90)).stream()
                .map(row -> row.song().songId())
                .toList();
    }

    private static Clock at(LocalDate day) {
        return Clock.fixed(day.atTime(12, 0).atZone(ClockConfig.SERVICE_ZONE).toInstant(), ClockConfig.SERVICE_ZONE);
    }
}
