package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.config.CatalogExpandProperties;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.CandidateRejectReason;
import io.github.haengguk.wavespace.services.catalog.PickedArtists.PickedArtist;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class CandidateScreeningTests {

    private static final long ARTIST = 100L;
    private static final long ALLOWED = 200L;
    private static final long PICKED = 300L;

    private final CandidateScreening screening = new CandidateScreening(new Binder(new MapConfigurationPropertySource(
            Map.of("app.catalog.expand.allowed-artist-ids", String.valueOf(ALLOWED))))
            .bindOrCreate("app.catalog.expand", CatalogExpandProperties.class),
            new PickedArtists(List.of(new PickedArtist(PICKED, "직접 고른 가수", true))));

    @ParameterizedTest
    @ValueSource(strings = {"Discover", "Undercover", "Coverdale", "Cover Drive", "Sleep", "Sleep Token", "Mr. Big",
            "디스커버리", "언더커버", "리커버", "MR. CHILDREN", "Karaokeman", "Sydnie Christmas", "Billie Holiday"})
    void 잡음과_글자만_겹치는_실제_아티스트는_통과한다(String name) {
        assertThat(screening.rejectsName(ARTIST, name)).isFalse();
        assertThat(screening.judge(ARTIST, name, "Rock", ordinarySongs(5))).isEmpty();
    }

    @Test
    void 직접_고른_아티스트는_허용한_아티스트처럼_이름과_장르로_거르지_않고_곡_수만_본다() {
        assertThat(screening.allowedArtistIds()).containsExactlyInAnyOrder(ALLOWED, PICKED);
        assertThat(screening.rejectsName(PICKED, "White Noise Machine")).isFalse();
        assertThat(screening.judge(PICKED, "White Noise Machine", "Karaoke", ordinarySongs(3))).isEmpty();
        assertThat(screening.judge(PICKED, "White Noise Machine", "Karaoke", ordinarySongs(2)))
                .contains(CandidateRejectReason.TOO_FEW_SONGS);
    }

    @ParameterizedTest
    @ValueSource(strings = {"Off the Record Karaoke", "Rain Sounds Lab", "금영노래방", "The Backing Track Band",
            "White  Noise Machine", "백색 소음", "수면음악 연구소", "MR 반주", "In the Style of Queen", "ＫＡＲＡＯＫＥ",
            "Christmas Songs", "Best Christmas Music", "크리스마스 캐럴"})
    void 잡음이_확실한_이름은_곡을_보지_않고_제외한다(String name) {
        assertThat(screening.rejectsName(ARTIST, name)).isTrue();
        assertThat(screening.judge(ARTIST, name, "Pop", ordinarySongs(5))).contains(CandidateRejectReason.NAME);
    }

    @Test
    void 애매한_단어는_곡_절반_이상에도_잡음_표시가_있을_때만_제외한다() {
        List<ItunesResultDto> half = List.of(song("Yesterday", "Beatles Covers"), song("Hey Jude", "Beatles Covers"),
                song("My Own Song", "First"), song("Another", "First"));
        List<ItunesResultDto> less = List.of(song("Yesterday", "Beatles Covers"), song("My Own Song", "First"),
                song("Another", "First"));

        assertThat(screening.judge(ARTIST, "Acoustic Covers Club", "Pop", half)).contains(CandidateRejectReason.NAME);
        assertThat(screening.judge(ARTIST, "Acoustic Covers Club", "Pop", less)).isEmpty();
        assertThat(screening.judge(ARTIST, "Ordinary Band", "Pop", half)).isEmpty();
        assertThat(screening.judge(ARTIST, "피아노 커버", "Pop",
                List.of(song("밤편지 (커버)", "모음"), song("좋은 날 (커버)", "모음"), song("에잇 (커버)", "모음"))))
                .contains(CandidateRejectReason.NAME);
    }

    @Test
    void 자기_이름이_든_제목과_앨범은_잡음_근거로_보지_않는다() {
        List<ItunesResultDto> songs = List.of(song("Dragonaut", "Sleep's Holy Mountain"),
                song("The Druid", "Sleep's Holy Mountain"), song("Aquarian", "Sleep's Holy Mountain"));

        assertThat(screening.judge(ARTIST, "Sleep", "Metal", songs)).isEmpty();
        assertThat(screening.judge(ARTIST, "Sleep", "New Age", List.of(song("Deep Sleep 1", "Deep Sleep"),
                song("Deep Sleep 2", "Deep Sleep"), song("Deep Sleep 3", "Deep Sleep"))))
                .contains(CandidateRejectReason.NAME);
    }

    @Test
    void 노래방_운동_어린이_코미디_낭독_장르는_제외한다() {
        for (String genre : List.of("Karaoke", "가라오케", "Fitness & Workout", "운동", "Children's Music", "Comedy",
                "Standup Comedy", "Spoken Word", "낭송")) {
            assertThat(screening.judge(ARTIST, "가수", genre, ordinarySongs(5))).as(genre)
                    .contains(CandidateRejectReason.GENRE);
        }
        ItunesResultDto story = song("옛날이야기", "전집");
        story.setPrimaryGenreName("어린이 음악");
        assertThat(screening.judge(ARTIST, "가수", "Pop", List.of(story, story, song("곡", "앨범"), song("곡 2", "앨범"))))
                .contains(CandidateRejectReason.GENRE);
        assertThat(screening.judge(ARTIST, "가수", "Pop", List.of(story, song("곡", "앨범"), song("곡 2", "앨범"))))
                .isEmpty();
        assertThat(screening.judge(ARTIST, "가수", null, ordinarySongs(3))).isEmpty();
    }

    @Test
    void 반주를_뺀_곡이_세_곡보다_적으면_제외한다() {
        assertThat(screening.judge(ARTIST, "신인", "Pop", ordinarySongs(2)))
                .contains(CandidateRejectReason.TOO_FEW_SONGS);
        assertThat(screening.judge(ARTIST, "신인", "Pop", List.of()))
                .contains(CandidateRejectReason.TOO_FEW_SONGS);
        assertThat(screening.judge(ARTIST, "신인", "Pop",
                List.of(song("첫 곡", "싱글"), song("첫 곡 (Inst.)", "싱글"), song("둘째 곡", "싱글"))))
                .contains(CandidateRejectReason.TOO_FEW_SONGS);
        assertThat(screening.judge(ARTIST, "신인", "Pop", ordinarySongs(3))).isEmpty();
    }

    @Test
    void 허용한_아티스트는_이름과_장르로_거르지_않지만_곡_수는_확인한다() {
        assertThat(screening.rejectsName(ALLOWED, "White Noise")).isFalse();
        assertThat(screening.judge(ALLOWED, "White Noise", "Comedy", ordinarySongs(3))).isEmpty();
        assertThat(screening.judge(ALLOWED, "White Noise", "Electronic", ordinarySongs(2)))
                .contains(CandidateRejectReason.TOO_FEW_SONGS);
    }

    @ParameterizedTest
    @ValueSource(strings = {"Song (Inst.)", "Song (inst)", "Song (Instrumental)", "Song [Instrumental]", "Song (MR)",
            "Song (MR Ver.)", "Song (Karaoke Ver.)", "Song (feat. Guest) [Karaoke Version]", "노래 （Inst.）",
            "노래 (노래방 버전)"})
    void 반주_표시가_괄호에_있는_곡은_대표곡에서_뺀다(String title) {
        assertThat(CandidateScreening.isBackingTrack(title)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"Mr. Brightside", "Mr.Mr.", "Mr. Brownstone", "Song (Mr. Remix)", "Song (feat. MR)",
            "Song (feat. MR. PARK)", "Instrumental", "Institute (Live)", "Karaoke Night"})
    void 괄호_밖이거나_글자만_비슷한_곡은_남긴다(String title) {
        assertThat(CandidateScreening.isBackingTrack(title)).isFalse();
        assertThat(CandidateScreening.withoutBackingTracks(List.of(song(title, "앨범")))).hasSize(1);
    }

    private static List<ItunesResultDto> ordinarySongs(int count) {
        List<ItunesResultDto> songs = new ArrayList<>();
        for (int i = 1; i <= count; i++) {
            songs.add(song("Song " + i, "Album"));
        }
        return songs;
    }

    private static ItunesResultDto song(String title, String album) {
        ItunesResultDto song = new ItunesResultDto();
        song.setTrackName(title);
        song.setCollectionName(album);
        song.setPrimaryGenreName("Pop");
        return song;
    }
}
