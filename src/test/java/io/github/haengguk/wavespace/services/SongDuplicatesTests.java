package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Song;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SongDuplicatesTests {

    @Test
    void 대소문자_공백_기호_괄호_부가_표기를_무시하고_같은_곡으로_본다() {
        assertThat(SongDuplicates.normalize("Thunder")).isEqualTo("thunder");
        assertThat(SongDuplicates.normalize("  THUNDER ")).isEqualTo("thunder");
        assertThat(SongDuplicates.normalize("Thunder (Single Version)")).isEqualTo("thunder");
        assertThat(SongDuplicates.normalize("Enemy [from Arcane]")).isEqualTo("enemy");
        assertThat(SongDuplicates.normalize("Don't Stop")).isEqualTo(SongDuplicates.normalize("Dont  Stop"));
        assertThat(SongDuplicates.normalize("봄날 (Spring Day)")).isEqualTo("봄날");
        assertThat(SongDuplicates.normalize("ＴＨＵＮＤＥＲ")).isEqualTo("thunder");
    }

    @Test
    void 참여_아티스트_순서와_구분자가_달라도_같은_집합이면_같은_곡이다() {
        Song first = song(1L, "Enemy", "Imagine Dragons, JID, Arcane & League of Legends Music", 2, 4.0);
        Song second = song(2L, "Enemy", "Imagine Dragons, JID, League of Legends Music & Arcane", 5, 3.0);
        Song featured = song(3L, "Enemy", "Imagine Dragons feat. JID, Arcane, League of Legends Music", 1, 5.0);

        assertThat(SongDuplicates.artistKey(first.getArtist())).isEqualTo(SongDuplicates.artistKey(second.getArtist()));
        assertThat(SongDuplicates.representatives(List.of(first, second, featured))).containsExactly(second);
    }

    @Test
    void 참여_아티스트가_하나라도_다르면_다른_곡이고_이름_속_feat는_자르지_않는다() {
        Song duo = song(1L, "Enemy", "Imagine Dragons & JID", 1, 4.0);
        Song solo = song(2L, "Enemy", "Imagine Dragons", 1, 4.0);

        assertThat(SongDuplicates.representatives(List.of(duo, solo))).containsExactlyInAnyOrder(duo, solo);
        assertThat(SongDuplicates.artistKey("Feathers")).isEqualTo("feathers");
        assertThat(SongDuplicates.artistKey("!!!")).isEqualTo("");
    }

    @Test
    void 제목_전체가_괄호이면_괄호_안을_그대로_쓰고_제목이_없으면_같은_곡으로_묶지_않는다() {
        assertThat(SongDuplicates.normalize("(Untitled)")).isEqualTo("untitled");

        Song first = song(1L, null, "가수", 1, 3.0);
        Song second = song(2L, "", "가수", 1, 3.0);

        assertThat(SongDuplicates.representatives(List.of(first, second))).hasSize(2);
    }

    @Test
    void 제목이_같아도_아티스트가_다르면_다른_곡이다() {
        Song original = song(1L, "Believer", "Imagine Dragons", 3, 4.0);
        Song cover = song(2L, "Believer", "Someone Else", 3, 4.0);

        assertThat(SongDuplicates.representatives(List.of(original, cover))).containsExactlyInAnyOrder(original, cover);
    }

    @Test
    void 같은_곡이면_리뷰가_많은_쪽_하나만_남긴다() {
        Song single = song(1L, "Thunder", "Imagine Dragons", 2, 4.9);
        Song album = song(2L, "Thunder (Album Version)", "imagine dragons", 5, 3.5);

        assertThat(SongDuplicates.representatives(List.of(single, album))).containsExactly(album);
        assertThat(SongDuplicates.representatives(List.of(album, single))).containsExactly(album);
    }

    @Test
    void 리뷰_수가_같으면_평균이_높은_쪽_그것도_같으면_먼저_저장된_쪽을_남긴다() {
        Song lowRated = song(1L, "Enemy", "Imagine Dragons", 3, 3.0);
        Song highRated = song(2L, "Enemy", "Imagine Dragons", 3, 4.0);
        Song older = song(3L, "Radioactive", "Imagine Dragons", 1, 4.0);
        Song newer = song(4L, "Radioactive", "Imagine Dragons", 1, 4.0);

        assertThat(SongDuplicates.representatives(List.of(lowRated, highRated, newer, older)))
                .containsExactly(highRated, older);
    }

    @Test
    void 남은_곡은_평균_평점_리뷰_수_순으로_늘어놓는다() {
        Song low = song(1L, "A", "가수", 9, 3.0);
        Song highFew = song(2L, "B", "가수", 1, 4.5);
        Song highMany = song(3L, "C", "가수", 7, 4.5);

        assertThat(SongDuplicates.representatives(List.of(low, highFew, highMany)))
                .containsExactly(highMany, highFew, low);
    }

    private static Song song(Long id, String title, String artist, long reviewCount, double averageRating) {
        Song song = new Song();
        song.setId(id);
        song.setTitle(title);
        song.setArtist(artist);
        song.applyReviewStats(reviewCount, averageRating);
        return song;
    }
}
