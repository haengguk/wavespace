package io.github.haengguk.wavespace.services;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class RecommendedSongsTests {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 26);

    @Test
    void 추천_곡은_겹치지_않고_하루치_묶음으로_나누어떨어진다() {
        assertThat(RecommendedSongs.TRACK_IDS).doesNotHaveDuplicates();
        assertThat(RecommendedSongs.TRACK_IDS.size() % RecommendedSongs.PER_DAY).isZero();
    }

    @Test
    void 날마다_다른_묶음이_앞에_오고_한_바퀴_돌면_모든_곡이_한_번씩_나온다() {
        int days = RecommendedSongs.TRACK_IDS.size() / RecommendedSongs.PER_DAY;
        Set<Long> shown = new HashSet<>();
        for (int day = 0; day < days; day++) {
            shown.addAll(firstSongs(TODAY.plusDays(day)));
        }

        assertThat(shown).containsExactlyInAnyOrderElementsOf(RecommendedSongs.TRACK_IDS);
        assertThat(firstSongs(TODAY.plusDays(days))).isEqualTo(firstSongs(TODAY));
    }

    @Test
    void 그날_묶음_뒤에는_나머지_곡이_빠짐없이_이어진다() {
        assertThat(RecommendedSongs.trackIdsOn(TODAY))
                .containsExactlyInAnyOrderElementsOf(RecommendedSongs.TRACK_IDS);
    }

    private List<Long> firstSongs(LocalDate date) {
        return RecommendedSongs.trackIdsOn(date).subList(0, RecommendedSongs.PER_DAY);
    }
}
