package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

@PostgreSqlIntegrationTest
class SongTitleSearchTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 300);
    private static final PageRequest PAGE = PageRequest.of(0, 5, Sort.by(Sort.Direction.DESC, "reviewCount"));

    @Autowired
    private SongService songService;
    @Autowired
    private SongRepository songRepository;

    // 다른 테스트가 남긴 곡과 섞이지 않는 아티스트 이름
    private String band;
    private Song lush;

    @BeforeEach
    void setUp() {
        band = "Bluesy" + UUID.randomUUID().toString().substring(0, 8);
        lush = save("LUSH (feat. quinn_)", "Monday Off With " + band, CatalogStatus.ACTIVE, 0);
        save("Mojito", "Monday Off With " + band, CatalogStatus.ACTIVE, 3);
        save("LUSH", "Tuesday " + band, CatalogStatus.UNAVAILABLE, 9);
    }

    @Test
    void 제목과_아티스트를_함께_적으면_둘_다_맞는_곡만_찾는다() {
        assertThat(ids("LUSH monday off " + band)).containsExactly(lush.getId());
        assertThat(ids("lush - Monday Off With " + band.toUpperCase())).containsExactly(lush.getId());
        assertThat(ids(band + " lush")).containsExactly(lush.getId());
        assertThat(ids("LUSH sunday " + band)).isEmpty();
    }

    @Test
    void 스토어에서_내려간_곡은_낱말로도_찾지_않는다() {
        assertThat(ids("lush tuesday " + band)).isEmpty();
    }

    @Test
    void 제목에_검색어가_그대로_있는_곡이_있으면_제목만으로_찾는다() {
        Song sameWords = save("Night " + band, "Someone", CatalogStatus.ACTIVE, 0);
        save("Night", band, CatalogStatus.ACTIVE, 5);

        assertThat(ids("night " + band)).containsExactly(sameWords.getId());
    }

    @Test
    void 띄어_쓰지_않은_검색어는_기호로_쪼개_찾지_않는다() {
        assertThat(ids("lush-" + band)).isEmpty();
    }

    @Test
    void 와일드카드와_긴_문장도_오류_없이_처리한다() {
        assertThat(ids("% _")).isEmpty();
        assertThat(ids("lush " + band + " %")).containsExactly(lush.getId());
        assertThat(ids("lush " + band + " monday off with quinn feat 1 2 3 4 5 6 7 8 9")).isEmpty();
    }

    private List<Long> ids(String query) {
        return songService.searchByTitle(query, PAGE).getContent().stream().map(SongResponseDto::getId).toList();
    }

    private Song save(String title, String artist, CatalogStatus status, int reviewCount) {
        Song song = new Song();
        song.setItunesTrackId(IDS.incrementAndGet());
        song.setTitle(title);
        song.setArtist(artist);
        song.setAlbum("앨범");
        song.setCatalogStatus(status);
        song.applyReviewStats(reviewCount, 4.0);
        return songRepository.saveAndFlush(song);
    }
}
