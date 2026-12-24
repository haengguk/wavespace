package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.SongVersionService.LinkResult;
import io.github.haengguk.wavespace.services.catalog.ArtistDigTrackWriter;
import io.github.haengguk.wavespace.services.catalog.CatalogChartWriter;
import io.github.haengguk.wavespace.services.catalog.CatalogSongWriter;
import io.github.haengguk.wavespace.services.catalog.GenreTopTrackWriter;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

// 곡을 저장하는 경로마다 같은 곡의 다른 판이 묶이는지, 하루 한 번 점검이 빠진 곡을 채우는지 확인
@PostgreSqlIntegrationTest
class SongVersionLinkIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 24, 5, 50);
    private static final String TITLE = "Heavy Serenade";

    @Autowired
    private SongVersionService songVersionService;
    @Autowired
    private SongService songService;
    @Autowired
    private CatalogChartWriter chartWriter;
    @Autowired
    private ArtistDigTrackWriter digTrackWriter;
    @Autowired
    private GenreTopTrackWriter genreTopWriter;
    @Autowired
    private CatalogSongWriter catalogSongWriter;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private JdbcTemplate jdbc;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private long artistId;

    @BeforeEach
    void setUp() {
        artistId = SEQUENCE.incrementAndGet();
    }

    // 장르 인기곡과 차트는 다른 테스트가 비어 있다고 보므로 만든 것만 정리
    @AfterEach
    void cleanUp() {
        jdbc.update("DELETE FROM genre_top_tracks WHERE song_id IN (SELECT id FROM songs WHERE itunes_artist_id = ?)",
                artistId);
        jdbc.update("DELETE FROM chart_entries WHERE song_id IN (SELECT id FROM songs WHERE itunes_artist_id = ?)",
                artistId);
    }

    @Test
    void 사용자가_다른_판을_처음_담으면_먼저_있던_곡에_묶이고_평가_수와_평균을_이어받는다() {
        Song korean = save(TITLE, "NMIXX", 180_000);
        rate(korean, user(), "4");
        rate(korean, user(), "5");
        storeStats(korean, 2, 4.5);
        long americanTrackId = SEQUENCE.incrementAndGet();
        stubLookup(americanTrackId, TITLE, "엔믹스", 181_000);

        Song american = songService.findOrCreate(americanTrackId);

        assertThat(american.getVersionGroupId()).isEqualTo(korean.getId());
        assertThat(american.getReviewCount()).isEqualTo(2);
        assertThat(american.getAverageRating()).isEqualTo(4.5);
        assertThat(reload(korean).getVersionGroupId()).isEqualTo(korean.getId());
        assertThat(songVersionService.versionIds(korean.getId())).containsExactly(korean.getId(), american.getId());
        assertThat(songVersionService.versionIds(american.getId())).containsExactly(korean.getId(), american.getId());
    }

    @Test
    void 다른_버전이거나_번호나_길이를_모르는_곡은_묶지_않는다() {
        Song original = save("Zombie", "가수", 210_000);
        Song withoutDuration = save("Zombie", "가수", null);
        Song withoutArtist = songRepository.save(song("Zombie", "가수", 210_000, null));
        long englishTrackId = SEQUENCE.incrementAndGet();
        stubLookup(englishTrackId, "Zombie (English Ver.)", "가수", 210_000);

        Song english = songService.findOrCreate(englishTrackId);
        songVersionService.linkAll();

        for (Song song : List.of(original, withoutDuration, withoutArtist, english)) {
            assertThat(reload(song).getVersionGroupId()).isNull();
            assertThat(songVersionService.versionIds(song.getId())).containsExactly(song.getId());
        }
    }

    @Test
    void 차트로_들어온_다른_판도_바로_묶인다() {
        Song stored = save(TITLE, "NMIXX", 180_000);
        Song charted = song(TITLE, "NMIXX", 180_500, artistId);

        chartWriter.replaceSongChart("KR", NOW, List.of(charted.getItunesTrackId()), List.of(charted));

        assertThat(byTrack(charted).getVersionGroupId()).isEqualTo(stored.getId());
    }

    // 한 번에 저장한 곡끼리도 서로 다른 판일 수 있음
    @Test
    void 디깅_대표곡으로_들어온_곡은_함께_저장한_곡과도_묶인다() {
        Artist artist = artistRepository.save(new Artist(artistId, "NMIXX"));
        Song single = song(TITLE, "NMIXX", 180_000, artistId);
        Song album = song(TITLE, "NMIXX", 180_000, artistId);
        Song live = song(TITLE + " (Live)", "NMIXX", 180_000, artistId);

        digTrackWriter.replace(artist.getId(), List.of(single, album, live), NOW);

        Long baseId = byTrack(single).getId();
        assertThat(byTrack(single).getVersionGroupId()).isEqualTo(baseId);
        assertThat(byTrack(album).getVersionGroupId()).isEqualTo(baseId);
        assertThat(byTrack(live).getVersionGroupId()).isNull();
    }

    @Test
    void 장르_인기곡으로_들어온_다른_판도_바로_묶인다() {
        Song stored = save(TITLE, "NMIXX", 180_000);
        Song top = song(TITLE, "NMIXX", 180_000, artistId);

        genreTopWriter.replace(PreferredGenre.KPOP, List.of(top.getItunesTrackId()), List.of(top), NOW);

        assertThat(byTrack(top).getVersionGroupId()).isEqualTo(stored.getId());
    }

    @Test
    void 점검은_따로_저장된_곡을_묶고_갈린_평가를_합쳐_모든_판에_저장한다() {
        Song korean = save(TITLE, "NMIXX", 180_000);
        Song american = save(TITLE, "NMIXX", 180_000);
        rate(korean, user(), "4");
        rate(american, user(), "5");
        Review deleted = rate(american, user(), "1");
        deleted.markDeleted();
        reviewRepository.save(deleted);

        LinkResult result = songVersionService.linkAll();

        assertThat(result.linked()).isPositive();
        for (Song song : List.of(korean, american)) {
            Song reloaded = reload(song);
            assertThat(reloaded.getVersionGroupId()).isEqualTo(korean.getId());
            assertThat(reloaded.getReviewCount()).isEqualTo(2);
            assertThat(reloaded.getAverageRating()).isEqualTo(4.5);
        }
        assertThat(songVersionService.linkAll().linked()).isZero();
    }

    @Test
    void 발매_연도가_10년_넘게_차이_나는_재녹음은_저장할_때도_점검에서도_묶지_않는다() {
        Song original = released(1983);
        Song rerecorded = released(2018);
        long trackId = SEQUENCE.incrementAndGet();
        stubLookup(trackId, TITLE, "NMIXX", 180_000);

        // 길이는 1983년 곡과도 같지만 2026년에 나온 판이라 2018년 곡에 묶임
        Song newest = songService.findOrCreate(trackId);
        songVersionService.linkAll();

        assertThat(reload(original).getVersionGroupId()).isNull();
        assertThat(reload(rerecorded).getVersionGroupId()).isEqualTo(rerecorded.getId());
        assertThat(newest.getVersionGroupId()).isEqualTo(rerecorded.getId());
    }

    @Test
    void 한_사람이_양쪽에_모두_평가했으면_묶지_않고_건수만_남긴다() {
        int before = songVersionService.linkAll().conflicts();
        Song korean = save(TITLE, "NMIXX", 180_000);
        Song american = save(TITLE, "NMIXX", 180_000);
        User both = user();
        rate(korean, both, "4");
        rate(american, both, "5");

        LinkResult result = songVersionService.linkAll();

        assertThat(result.conflicts()).isEqualTo(before + 1);
        assertThat(result.linked()).isZero();
        assertThat(reload(korean).getVersionGroupId()).isNull();
        assertThat(reload(american).getVersionGroupId()).isNull();
    }

    @Test
    void 재검증에서_길이가_채워진_곡은_다음_점검에서_이미_있는_묶음에_들어간다() {
        Song late = save(TITLE, "NMIXX", null);
        Song korean = save(TITLE, "NMIXX", 180_000);
        Song american = save(TITLE, "NMIXX", 180_000);
        songVersionService.linkAll();
        assertThat(reload(late).getVersionGroupId()).isNull();

        Song fresh = song(TITLE, "NMIXX", 179_000, artistId);
        catalogSongWriter.apply(List.of(late.getItunesTrackId()), Map.of(late.getItunesTrackId(), fresh), NOW);
        songVersionService.linkAll();

        assertThat(reload(late).getVersionGroupId()).isEqualTo(korean.getId());
        assertThat(songVersionService.versionIds(late.getId()))
                .containsExactly(late.getId(), korean.getId(), american.getId());
    }

    @Test
    void 재검증으로_제목이_바뀌어도_묶음은_풀리지_않는다() {
        Song korean = save(TITLE, "NMIXX", 180_000);
        Song american = save(TITLE, "NMIXX", 180_000);
        songVersionService.linkAll();

        Song renamed = song(TITLE + " (Remastered)", "NMIXX", 180_000, artistId);
        catalogSongWriter.apply(List.of(american.getItunesTrackId()),
                Map.of(american.getItunesTrackId(), renamed), NOW);
        songVersionService.linkAll();

        assertThat(reload(american).getTitle()).isEqualTo(TITLE + " (Remastered)");
        assertThat(reload(american).getVersionGroupId()).isEqualTo(korean.getId());
    }

    private Song save(String title, String artist, Integer durationMs) {
        return songRepository.save(song(title, artist, durationMs, artistId));
    }

    private Song released(int releaseYear) {
        Song song = song(TITLE, "NMIXX", 180_000, artistId);
        song.setReleaseYear(releaseYear);
        return songRepository.save(song);
    }

    private static Song song(String title, String artist, Integer durationMs, Long itunesArtistId) {
        Song song = new Song();
        song.setItunesTrackId(SEQUENCE.incrementAndGet());
        song.setTitle(title);
        song.setArtist(artist);
        song.setDurationMs(durationMs);
        song.setItunesArtistId(itunesArtistId);
        return song;
    }

    private void stubLookup(long trackId, String title, String artist, long durationMs) {
        ItunesResultDto result = new ItunesResultDto();
        result.setTrackId(trackId);
        result.setTrackName(title);
        result.setArtistName(artist);
        result.setArtistId(artistId);
        result.setReleaseDate("2026-05-01T07:00:00Z");
        result.setTrackTimeMillis(durationMs);
        when(musicSearchService.lookupTrack(trackId)).thenReturn(Optional.of(result));
    }

    private User user() {
        return userRepository.save(new User("song-version-" + SEQUENCE.incrementAndGet(), "unused"));
    }

    private Review rate(Song song, User user, String rating) {
        Review review = new Review();
        review.setSong(song);
        review.setUser(user);
        review.setRating(new BigDecimal(rating));
        return reviewRepository.save(review);
    }

    private void storeStats(Song song, int count, double average) {
        jdbc.update("UPDATE songs SET review_count = ?, average_rating = ? WHERE id = ?", count, average, song.getId());
    }

    private Song reload(Song song) {
        return songRepository.findById(song.getId()).orElseThrow();
    }

    private Song byTrack(Song song) {
        return songRepository.findByItunesTrackId(song.getItunesTrackId()).orElseThrow();
    }
}
