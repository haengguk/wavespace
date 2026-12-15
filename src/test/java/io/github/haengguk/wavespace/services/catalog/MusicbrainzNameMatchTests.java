package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.services.catalog.MusicBrainzClient.ArtistCandidate;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class MusicbrainzNameMatchTests {

    @Test
    void 이름이나_별칭이_정규화해서_같고_점수가_충분해야_같은_이름이다() {
        Set<String> names = Set.of(ArtistNames.normalize("OOHYO"), ArtistNames.normalize("우효"));

        assertThat(MusicbrainzNameMatch.sameName(new ArtistCandidate("a", "Oohyo", 100, List.of()), names)).isTrue();
        assertThat(MusicbrainzNameMatch.sameName(new ArtistCandidate("b", "OOHYO Band", 95, List.of("우효")), names))
                .isTrue();
        assertThat(MusicbrainzNameMatch.sameName(new ArtistCandidate("c", "OOHYO", 80, List.of()), names)).isFalse();
        assertThat(MusicbrainzNameMatch.sameName(new ArtistCandidate("d", "OOHYOO", 100, List.of()), names))
                .isFalse();
    }

    @Test
    void 앨범_제목은_iTunes_형태_표시와_끝의_판본_표시를_떼고_비교한다() {
        Set<String> ours = MusicbrainzNameMatch.normalizedTitles(
                List.of("Where We Were Together - EP", "Bonus (Deluxe Edition)", "  ", "(Untitled)"));

        assertThat(MusicbrainzNameMatch.sharesTitle(List.of("where we were together"), ours)).isTrue();
        assertThat(MusicbrainzNameMatch.sharesTitle(List.of("Bonus [Remastered]"), ours)).isTrue();
        assertThat(MusicbrainzNameMatch.sharesTitle(List.of("(Untitled)"), ours)).isTrue();
        assertThat(MusicbrainzNameMatch.sharesTitle(List.of("Another Album", ""), ours)).isFalse();
    }
}
