package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongVersionRepository.SongVersion;
import io.github.haengguk.wavespace.services.SongVersionMatcher.Link;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SongVersionMatcherTests {

    private static final long NMIXX = 1600411676L;

    @Test
    void 나라마다_따로_등록한_같은_곡을_먼저_저장된_곡에_묶는다() {
        assertThat(links(alone(277, NMIXX, "Heavy Serenade", 180_000), alone(160, NMIXX, "Heavy Serenade", 180_000)))
                .containsExactly(new Link(160, 277));
    }

    @Test
    void 제목의_대소문자와_공백과_기호만_다르면_같은_곡이다() {
        assertThat(links(alone(1, 7, "Don't Stop", 200_000), alone(2, 7, "DONT  STOP!", 200_000)))
                .containsExactly(new Link(1, 2));
    }

    // 아티스트 이름은 IVE와 아이브처럼 스토어마다 달라 번호로만 비교
    @Test
    void 아티스트_번호가_다르면_제목과_길이가_같아도_묶지_않는다() {
        assertThat(links(alone(1, 7, "Kitsch", 195_000), alone(2, 8, "Kitsch", 195_000))).isEmpty();
    }

    @Test
    void 괄호_안이_다르면_길이가_같아도_다른_곡이다() {
        assertThat(links(alone(1, 7, "Zombie", 210_000), alone(2, 7, "Zombie (English Ver.)", 210_000))).isEmpty();
        assertThat(links(alone(1, 7, "Beautiful", 210_000), alone(2, 7, "Beautiful (Instrumental)", 210_000)))
                .isEmpty();
        assertThat(links(alone(1, 7, "Take Care of You (feat. Syd)", 210_000),
                alone(2, 7, "Take Care of You (feat. King Princess)", 210_000))).isEmpty();
    }

    @Test
    void 길이_차이는_3초까지_같은_곡으로_본다() {
        assertThat(links(alone(1, 7, "Song", 200_000), alone(2, 7, "Song", 203_000))).containsExactly(new Link(1, 2));
        assertThat(links(alone(1, 7, "Song", 200_000), alone(2, 7, "Song", 203_001))).isEmpty();
        assertThat(links(alone(1, 7, "Horn of Plenty", 120_000), alone(2, 7, "Horn of Plenty", 203_000))).isEmpty();
    }

    // 요요 마가 1983년과 2018년에 녹음한 첼로 모음곡 1번은 길이 차이가 507ms
    @Test
    void 발매_연도_차이는_10년까지_같은_곡으로_본다() {
        assertThat(links(released(1, 200_000, 1983), released(2, 200_507, 2018))).isEmpty();
        assertThat(links(released(1, 200_000, 2010), released(2, 200_000, 2020))).containsExactly(new Link(1, 2));
        assertThat(links(released(1, 200_000, 2020), released(2, 200_000, 2010))).containsExactly(new Link(1, 2));
        assertThat(links(released(1, 200_000, 2010), released(2, 200_000, 2021))).isEmpty();
        assertThat(links(released(1, 200_000, 2021), released(2, 200_000, 2010))).isEmpty();
    }

    @Test
    void 어느_한쪽의_발매_연도를_모르면_길이까지만_비교한다() {
        assertThat(links(released(1, 200_000, 0), released(2, 200_000, 2018))).containsExactly(new Link(1, 2));
        assertThat(links(released(1, 200_000, 1983), released(2, 200_000, 0))).containsExactly(new Link(1, 2));
        assertThat(links(released(1, 200_000, 0), released(2, 203_001, 2018))).isEmpty();
    }

    @Test
    void 길이가_더_가까워도_발매_연도가_먼_기준_곡은_건너뛰고_다음_곡에_묶는다() {
        assertThat(links(released(1, 200_000, 1983), released(2, 202_000, 2018), released(3, 200_000, 2016)))
                .containsExactly(new Link(2, 3));
    }

    @Test
    void 기호만_있는_제목은_서로_묶지_않는다() {
        assertThat(links(alone(1, 7, "...", 200_000), alone(2, 7, "!!!", 200_000))).isEmpty();
    }

    @Test
    void 기준_곡하고만_비교해_3초씩_줄줄이_이어지지_않는다() {
        assertThat(links(alone(1, 7, "Song", 200_000), alone(2, 7, "Song", 203_000), alone(3, 7, "Song", 206_000)))
                .containsExactly(new Link(1, 2));
    }

    @Test
    void 여럿이_맞으면_길이가_가장_가까운_곡이고_같으면_번호가_작은_곡이다() {
        assertThat(links(base(1, 7, "Song", 200_000), base(5, 7, "Song", 204_000), alone(9, 7, "Song", 203_000)))
                .containsExactly(new Link(5, 9));
        assertThat(links(base(1, 7, "Song", 200_000), base(5, 7, "Song", 204_000), alone(9, 7, "Song", 202_000)))
                .containsExactly(new Link(1, 9));
    }

    // 재검증에서 뒤늦게 길이가 채워진 곡. 기준 곡을 바꾸면 이미 묶인 판과 3초 넘게 벌어질 수 있음
    @Test
    void 먼저_저장된_곡이_나중에_맞아도_이미_있는_묶음의_기준_곡은_그대로다() {
        assertThat(links(alone(3, 7, "Song", 200_000), base(5, 7, "Song", 201_000)))
                .containsExactly(new Link(5, 3));
    }

    @Test
    void 저장하지_않은_곡은_저장하면_묶일_기준_곡을_찾는다() {
        Song unsaved = unsaved(2026);

        assertThat(SongVersionMatcher.findBase(unsaved, List.of(alone(160, NMIXX, "Heavy Serenade", 180_000))))
                .contains(160L);
        assertThat(SongVersionMatcher.findBase(unsaved, List.of(alone(161, NMIXX, "Heavy Serenade (Inst.)", 180_000))))
                .isEmpty();
    }

    @Test
    void 저장하지_않은_곡도_발매_연도가_10년_넘게_차이_나는_곡은_건너뛴다() {
        List<SongVersion> songs = List.of(released(1, 180_000, 1983), released(2, 182_000, 2018));

        assertThat(SongVersionMatcher.findBase(unsaved(2020), songs)).contains(2L);
        assertThat(SongVersionMatcher.findBase(unsaved(2000), songs)).isEmpty();
        assertThat(SongVersionMatcher.findBase(unsaved(0), songs)).contains(1L);
    }

    private static List<Link> links(SongVersion... songs) {
        return SongVersionMatcher.findLinks(List.of(songs));
    }

    private static SongVersion alone(long id, long artistId, String title, int durationMs) {
        return new SongVersion(id, null, artistId, title, durationMs, 0, null);
    }

    private static SongVersion released(long id, int durationMs, int releaseYear) {
        return new SongVersion(id, null, NMIXX, "Heavy Serenade", durationMs, releaseYear, null);
    }

    private static Song unsaved(int releaseYear) {
        Song unsaved = new Song();
        unsaved.setItunesTrackId(1892154309L);
        unsaved.setItunesArtistId(NMIXX);
        unsaved.setTitle("Heavy Serenade");
        unsaved.setDurationMs(180_000);
        unsaved.setReleaseYear(releaseYear);
        return unsaved;
    }

    private static SongVersion base(long id, long artistId, String title, int durationMs) {
        return new SongVersion(id, null, artistId, title, durationMs, 0, id);
    }
}
