package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.DigReasonDto;
import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.DigSource;
import io.github.haengguk.wavespace.models.WeeklyDigCreatedBy;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.ItemRow;
import io.github.haengguk.wavespace.repositories.WeeklyDigRepository.ItemStateRow;
import io.github.haengguk.wavespace.services.DigSessionService.Pick;
import io.github.haengguk.wavespace.support.DigFixture;
import io.github.haengguk.wavespace.support.DigFixture.TestArtist;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

// 실제로 고른 주간 묶음의 근거가 PostgreSQL에 저장했다가 읽어도 그대로인지
class WeeklyDigReasonIntegrationTests extends DigCardsTestBase {

    private static final String KOREAN_ROCK = "Korean Rock";

    @Autowired
    private WeeklyDigRepository weeklyDigRepository;
    @Autowired
    private WeeklyDigWriter writer;
    @Autowired
    private WeeklyDigReasons reasons;

    private long me;

    @AfterEach
    void tearDown() {
        weeklyDigRepository.deleteAllByUserId(me);
    }

    @Test
    void 묶음의_근거는_저장했다가_읽어도_문구_재료가_같다() {
        fixture.clearGenres(List.of(KOREAN_ROCK));
        me = fixture.user("weekly-reasons");
        TestArtist rated = fixture.artist("Rated Seed", DigFixture.UNNAMED_GENRE);
        fixture.rate(me, rated, 1);
        fixture.similar(rated, 4);
        fixture.digTrack(rated.id(), fixture.song(rated.itunesId(), DigFixture.UNNAMED_GENRE), 2);
        fixture.subgenre(rated, AppleSubgenre.GRUNGE);
        fixture.subgenre(fixture.artist("Subgenre Mate", DigFixture.UNNAMED_GENRE), AppleSubgenre.GRUNGE);
        // 국내 몫 두 장이 한 장은 레이블, 한 장은 장르에서 나오게 함
        TestArtist labelSeed = fixture.artist("Label Seed", "Trot");
        TestArtist labelMate = fixture.artist("Label Mate", DigFixture.UNNAMED_GENRE);
        String label = "Reason Label " + labelSeed.id();
        fixture.label(labelSeed, "LABEL", label);
        fixture.label(labelMate, "LABEL", label);
        fixture.label(labelMate, "DISTRIBUTOR", "Kakao Entertainment");
        fixture.save(me, labelSeed, 2);
        fixture.save(me, fixture.artist("Genre Seed", KOREAN_ROCK), 3);
        fixture.artist("Genre Mate", KOREAN_ROCK);
        fixture.preferredGenre(me, "JAZZ");
        fixture.genreTop("JAZZ", fixture.artist("Genre Top", DigFixture.UNNAMED_GENRE).songId(), 1);

        LocalDate week = WeeklyDigService.weekStartOf(LocalDate.now(clock));
        List<Pick> picks = service(2, true).pickWeekly(me, week, Set.of(), 15);

        assertThat(picks).extracting(Pick::source).contains(DigSource.SIMILAR_ARTIST, DigSource.KNOWN_ARTIST,
                DigSource.SUBGENRE_ARTIST, DigSource.LABEL_MATE, DigSource.GENRE_CATALOG, DigSource.GENRE_TOP);
        assertThat(reasonOf(picks, DigSource.SUBGENRE_ARTIST).genreLabel()).isEqualTo("그런지");
        assertThat(reasonOf(picks, DigSource.LABEL_MATE).label().name()).isEqualTo(label);
        assertThat(reasonOf(picks, DigSource.GENRE_CATALOG).genreLabel()).isEqualTo("한국 록");

        List<ItemRow> items = new ArrayList<>();
        picks.forEach(pick -> items.add(reasons.toItem(items.size() + 1, pick)));
        writer.save(me, week, WeeklyDigCreatedBy.OPEN, LocalDateTime.now(clock), items);
        List<ItemStateRow> rows = weeklyDigRepository.findItems(
                weeklyDigRepository.find(me, week).orElseThrow().id());

        assertThat(rows).extracting(ItemStateRow::songId)
                .containsExactlyElementsOf(picks.stream().map(pick -> pick.song().songId()).toList());
        assertThat(rows).extracting(reasons::toReason)
                .containsExactlyElementsOf(picks.stream().map(Pick::reason).toList());
    }

    private static DigReasonDto reasonOf(List<Pick> picks, DigSource source) {
        return picks.stream().filter(pick -> pick.source() == source).findFirst().orElseThrow().reason();
    }
}
