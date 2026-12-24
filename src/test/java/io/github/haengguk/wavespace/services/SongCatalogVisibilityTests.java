package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.GenreCountResponseDto;
import io.github.haengguk.wavespace.dto.SongResponseDto;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.SongVersionFixture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

@PostgreSqlIntegrationTest
class SongCatalogVisibilityTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 900);

    @Autowired
    private SongService songService;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private JdbcTemplate jdbc;

    private String token;
    private Song active;
    private Song unavailable;
    private Song removed;

    @BeforeEach
    void setUp() {
        token = UUID.randomUUID().toString().substring(0, 8);
        active = save("활성", CatalogStatus.ACTIVE, "VisA" + token, 2);
        unavailable = save("내려감", CatalogStatus.UNAVAILABLE, "VisB" + token, 7);
        removed = save("요청삭제", CatalogStatus.REMOVED, "VisC" + token, 9);
    }

    @Test
    void 제목_가수_장르_검색은_스토어에_있는_곡만_돌려준다() {
        PageRequest page = PageRequest.of(0, 20);

        assertThat(ids(songService.searchByTitle(token, page).getContent())).containsExactly(active.getId());
        assertThat(ids(songService.searchByArtist("가수" + token, page).getContent())).containsExactly(active.getId());
        assertThat(ids(songService.searchByGenre("VisB" + token, page).getContent())).isEmpty();
        assertThat(ids(songService.searchByGenre("VisA" + token, page).getContent())).containsExactly(active.getId());
    }

    @Test
    void 전체_목록과_평가된_곡_목록에서도_빠진다() {
        PageRequest page = PageRequest.of(0, 2000);

        assertThat(ids(songService.getSongs(page, false).getContent()))
                .contains(active.getId())
                .doesNotContain(unavailable.getId(), removed.getId());
        assertThat(ids(songService.getSongs(page, true).getContent()))
                .contains(active.getId())
                .doesNotContain(unavailable.getId(), removed.getId());
    }

    // 평가된 곡 목록은 스토어에 있는 판 중 가장 먼저 저장된 판 하나만
    @Test
    void 평가된_곡_목록에는_같은_곡의_다른_판이_한_번만_나온다() {
        Song second = save("둘째 판", CatalogStatus.ACTIVE, "VisD" + token, 0);
        Song third = save("셋째 판", CatalogStatus.ACTIVE, "VisD" + token, 0);
        SongVersionFixture.group(jdbc, unavailable, second, third);
        jdbc.update("UPDATE songs SET review_count = 1 WHERE version_group_id = ?", unavailable.getId());

        assertThat(ids(songService.getSongs(PageRequest.of(0, 2000), true).getContent()))
                .contains(second.getId())
                .doesNotContain(unavailable.getId(), third.getId());
    }

    @Test
    void 인기_곡에서_평가가_많아도_내려간_곡은_빠진다() {
        List<SongResponseDto> popular = songService.getPopularSongs(null, PageRequest.of(0, 2000), null).getContent();

        assertThat(ids(popular)).contains(active.getId()).doesNotContain(unavailable.getId(), removed.getId());
    }

    @Test
    void 장르_집계에는_내려간_곡만_있는_장르가_나오지_않는다() {
        List<GenreCountResponseDto> genres = songService.getGenreCounts();

        assertThat(genres).extracting(GenreCountResponseDto::genre)
                .doesNotContain("VisB" + token, "VisC" + token);
    }

    @Test
    void 아티스트의_대표곡과_통계에서_내려간_곡은_뺀다() {
        assertThat(ids(songService.getTopTracksByArtist("가수" + token))).containsExactly(active.getId());
        assertThat(songService.getArtistStats("가수" + token).reviewCount()).isEqualTo(2);
    }

    @Test
    void 내려간_곡의_상세는_열리지만_이미지와_스토어_링크는_숨긴다() {
        SongResponseDto hidden = songService.getSongResponseById(unavailable.getId());
        SongResponseDto visible = songService.getSongResponseById(active.getId());

        assertThat(hidden.getTitle()).isEqualTo(unavailable.getTitle());
        assertThat(hidden.getReviewCount()).isEqualTo(7);
        assertThat(hidden.getCatalogStatus()).isEqualTo(CatalogStatus.UNAVAILABLE);
        assertThat(hidden.getImageUrl()).isNull();
        assertThat(hidden.getStoreUrl()).isNull();
        assertThat(visible.getCatalogStatus()).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(visible.getImageUrl()).startsWith("https://");
        assertThat(visible.getStoreUrl()).startsWith("https://music.apple.com/");
    }

    @Test
    void 곡_엔티티는_내려가면_이미지를_숨기고_다시_나타나면_복구한다() {
        assertThat(unavailable.visibleImageUrl()).isNull();
        assertThat(active.visibleImageUrl()).isNotNull();

        unavailable.applyCatalogMetadata(active, LocalDateTime.now());

        assertThat(unavailable.getCatalogStatus()).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(unavailable.visibleImageUrl()).isNotNull();
    }

    private List<Long> ids(List<SongResponseDto> songs) {
        return songs.stream().map(SongResponseDto::getId).toList();
    }

    private Song save(String label, CatalogStatus status, String genre, int reviewCount) {
        Song song = new Song();
        song.setItunesTrackId(IDS.incrementAndGet());
        song.setTitle(label + " " + token);
        song.setArtist("가수" + token);
        song.setAlbum("앨범");
        song.setImageUrl("https://is1-ssl.mzstatic.com/" + token + "/100x100bb.jpg");
        song.setGenre(genre);
        song.setStoreUrl("https://music.apple.com/kr/album/x/1?i=" + song.getItunesTrackId());
        song.setStoreCountry("KR");
        song.setCatalogStatus(status);
        song.applyReviewStats(reviewCount, 4.0);
        return songRepository.saveAndFlush(song);
    }
}
