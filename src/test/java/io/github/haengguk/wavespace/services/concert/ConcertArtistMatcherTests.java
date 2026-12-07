package io.github.haengguk.wavespace.services.concert;

import io.github.haengguk.wavespace.dto.MatchableAlias;
import io.github.haengguk.wavespace.models.ArtistAliasSource;
import io.github.haengguk.wavespace.models.ConcertArtistStatus;
import io.github.haengguk.wavespace.models.ConcertMatchSource;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;
import io.github.haengguk.wavespace.services.concert.ConcertArtistMatcher.Decision;
import org.junit.jupiter.api.Test;

import java.util.List;

import static io.github.haengguk.wavespace.models.ArtistAliasSource.ITUNES;
import static io.github.haengguk.wavespace.models.ArtistAliasSource.WIKIDATA_ALIAS;
import static io.github.haengguk.wavespace.models.ArtistAliasSource.WIKIDATA_LABEL;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

// 공연명·출연진 예시는 2026-12-02 실제 KOPIS 공연을 따름
class ConcertArtistMatcherTests {

    private static MatchableAlias alias(long artistId, String alias, ArtistAliasSource source) {
        return alias(artistId, null, alias, source);
    }

    private static MatchableAlias alias(long artistId, String mbid, String alias, ArtistAliasSource source) {
        return new MatchableAlias(artistId, mbid, alias, ArtistNames.normalize(alias), source);
    }

    private static List<Decision> match(String title, String cast, MatchableAlias... aliases) {
        return ConcertArtistMatcher.match(title, cast, new ArtistAliasIndex(List.of(aliases)));
    }

    @Test
    void 출연진이_대표_이름과_같으면_확정한다() {
        List<Decision> decisions = match("겨울 콘서트", "이승철", alias(1, "이승철", ITUNES));

        assertThat(decisions).containsExactly(
                new Decision(1, ConcertArtistStatus.CONFIRMED, ConcertMatchSource.CAST, "이승철"));
    }

    @Test
    void 출연진이_위키데이터_별칭과만_같으면_본명일_수_있어_후보로_둔다() {
        List<Decision> decisions = match("겨울 콘서트", "박지연", alias(1, "GUMMY", ITUNES),
                alias(1, "박지연", WIKIDATA_ALIAS));

        assertThat(decisions).extracting(Decision::status).containsExactly(ConcertArtistStatus.SUGGESTED);
    }

    @Test
    void 공연명에_대표_이름이_있으면_출연진이_본명이어도_확정한다() {
        List<Decision> decisions = match("GUMMY Tour Concert: LOVE [서울]", "박지연",
                alias(1, "GUMMY", ITUNES), alias(1, "박지연", WIKIDATA_ALIAS));

        assertThat(decisions).containsExactly(
                new Decision(1, ConcertArtistStatus.CONFIRMED, ConcertMatchSource.TITLE, "GUMMY"));
    }

    @Test
    void 약한_근거도_출연진과_공연명이_함께_가리키면_확정한다() {
        MatchableAlias[] aliases = {alias(1, "GUMMY", ITUNES), alias(1, "거미", WIKIDATA_LABEL),
                alias(1, "박지연", WIKIDATA_ALIAS)};

        assertThat(match("거미 콘서트", "박지연", aliases)).containsExactly(
                new Decision(1, ConcertArtistStatus.CONFIRMED, ConcertMatchSource.CAST, "박지연"));
        assertThat(match("거미 콘서트", "김지연", aliases))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.SUGGESTED);
    }

    @Test
    void 위키데이터_별칭은_길어도_공연명만으로_확정하지_않고_같은_본명이_양쪽에_걸려도_후보로_둔다() {
        MatchableAlias[] aliases = {alias(1, "진영", ITUNES), alias(1, "Junior", WIKIDATA_ALIAS),
                alias(1, "박진영", WIKIDATA_ALIAS)};

        assertThat(match("SUPER JUNIOR-D&E LIVE TOUR", null, aliases))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.SUGGESTED);
        assertThat(match("박진영 콘서트: WET", "박진영", aliases))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.SUGGESTED);
    }

    @Test
    void 네_글자_이상_별칭은_띄어쓰기와_붙여_쓰기_모두_공연명에서_찾는다() {
        MatchableAlias korean = alias(1, "실리카겔", WIKIDATA_LABEL);
        MatchableAlias english = alias(1, "Silica Gel", ITUNES);

        assertThat(match("실리카겔 단독 공연, POWER ANDRE 99", null, korean, english))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.CONFIRMED);
        assertThat(match("실리카겔단독공연", null, korean, english))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.CONFIRMED);
        assertThat(match("SILICAGEL LIVE", null, korean, english))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.CONFIRMED);
        assertThat(match("실리카 겔 단독 공연", null, korean, english))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.CONFIRMED);
    }

    @Test
    void 영문_별칭은_다른_단어의_일부와_맞추지_않는다() {
        assertThat(match("Cornell Jazz Night", null, alias(1, "Nell", ITUNES))).isEmpty();
        assertThat(match("NELL'S SEASON OF GREY", null, alias(1, "Nell", ITUNES)))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.CONFIRMED);
    }

    @Test
    void 세_글자_대표_이름은_한_단어일_때만_확정하고_뒤에_글자가_붙으면_후보로_둔다() {
        MatchableAlias name = alias(1, "이무진", ITUNES);

        assertThat(match("이무진 전국투어 콘서트, 겨울", null, name))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.CONFIRMED);
        assertThat(match("이무진의 겨울", null, name))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.SUGGESTED);
    }

    @Test
    void 두_글자_이하는_공연명에서는_후보뿐이고_출연진과_같으면_확정한다() {
        MatchableAlias iu = alias(1, "IU", ITUNES);

        assertThat(match("IU CONCERT", null, iu))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.SUGGESTED);
        assertThat(match("겨울 콘서트", "IU", iu))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.CONFIRMED);
        assertThat(match("IUNIVERSE", null, iu)).isEmpty();
    }

    @Test
    void 다른_아티스트의_더_긴_이름_안에_든_짧은_이름은_버린다() {
        List<Decision> decisions = match("장기하와 얼굴들 다시 만나요", null,
                alias(1, "장기하", ITUNES), alias(2, "장기하와 얼굴들", ITUNES));

        assertThat(decisions).extracting(Decision::artistId).containsExactly(2L);
    }

    @Test
    void 여러_아티스트가_같은_별칭을_가지면_후보로_두고_같은_MBID면_한_명으로_본다() {
        List<Decision> ambiguous = match("새벽 공연", "소란", alias(1, "mbid-a", "소란", ITUNES),
                alias(2, "mbid-b", "소란", ITUNES));
        List<Decision> samePerson = match("새벽 공연", "소란", alias(1, "mbid-a", "소란", ITUNES),
                alias(2, "mbid-a", "소란", ITUNES));

        assertThat(ambiguous).extracting(Decision::status)
                .containsExactly(ConcertArtistStatus.SUGGESTED, ConcertArtistStatus.SUGGESTED);
        assertThat(samePerson).extracting(Decision::status)
                .containsExactly(ConcertArtistStatus.CONFIRMED, ConcertArtistStatus.CONFIRMED);
    }

    @Test
    void 출연진은_구분자와_외_등_괄호를_정리해_나눈다() {
        assertThat(ConcertArtistMatcher.castTokens("정은지 등")).containsExactly("정은지");
        assertThat(ConcertArtistMatcher.castTokens("김종국 외 3명, 박제신 / 이영우、 황슬기"))
                .containsExactly("김종국", "박제신", "이영우", "황슬기");
        assertThat(ConcertArtistMatcher.castTokens("이수(엠씨더맥스)"))
                .containsExactly("이수엠씨더맥스", "이수", "엠씨더맥스");
        assertThat(ConcertArtistMatcher.castTokens(" ")).isEmpty();
    }

    @Test
    void 단독_공연은_단독이_든_구간의_이름만_확정하고_부제의_이름은_후보로_둔다() {
        MatchableAlias[] aliases = {alias(1, "루아멜", ITUNES), alias(2, "Oasis", ITUNES)};

        assertThat(match("루아멜 연말 단독 공연, Journey: Oasis", null, aliases)).containsExactly(
                new Decision(1, ConcertArtistStatus.CONFIRMED, ConcertMatchSource.TITLE, "루아멜"),
                new Decision(2, ConcertArtistStatus.SUGGESTED, ConcertMatchSource.TITLE, "Oasis"));
        assertThat(match("Oasis 단독 내한공연 [서울]", null, aliases)).containsExactly(
                new Decision(2, ConcertArtistStatus.CONFIRMED, ConcertMatchSource.TITLE, "Oasis"));
        assertThat(match("실리카겔단독공연 - Oasis", null, alias(1, "실리카겔", ITUNES), alias(2, "Oasis", ITUNES)))
                .extracting(Decision::artistId, Decision::status)
                .containsExactly(tuple(1L, ConcertArtistStatus.CONFIRMED),
                        tuple(2L, ConcertArtistStatus.SUGGESTED));
    }

    @Test
    void 단독_표시가_없으면_구간과_상관없이_확정한다() {
        assertThat(match("LE SSERAFIM TOUR: PUREFLOW [오사카]", null, alias(1, "LE SSERAFIM", ITUNES)))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.CONFIRMED);
        assertThat(match("2026 연말 콘서트: Oasis", null, alias(1, "Oasis", ITUNES)))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.CONFIRMED);
    }

    @Test
    void 헌정_공연은_공연명의_이름을_후보로만_두고_출연진이_같으면_확정한다() {
        MatchableAlias oasis = alias(1, "Oasis", ITUNES);

        assertThat(match("Oasis 트리뷰트 콘서트", null, oasis))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.SUGGESTED);
        assertThat(match("A Tribute to Oasis", null, oasis))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.SUGGESTED);
        assertThat(match("비틀즈 헌정 공연", null, alias(2, "비틀즈", WIKIDATA_LABEL)))
                .extracting(Decision::status).containsExactly(ConcertArtistStatus.SUGGESTED);
        assertThat(match("Oasis 트리뷰트 콘서트", "Oasis", oasis)).containsExactly(
                new Decision(1, ConcertArtistStatus.CONFIRMED, ConcertMatchSource.CAST, "Oasis"));
    }

    @Test
    void 아무_별칭도_없으면_결과가_없다() {
        assertThat(match("크리스마스 콘서트", "김희진, 브루스 강", alias(1, "실리카겔", WIKIDATA_LABEL))).isEmpty();
    }
}
