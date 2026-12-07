package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ChartType;
import io.github.haengguk.wavespace.models.RecordType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.AppleChartClient.ChartFeed;
import io.github.haengguk.wavespace.services.catalog.AppleChartClient.ChartFeedEntry;
import io.github.haengguk.wavespace.services.catalog.ReleaseSyncService.ReleaseSyncResult;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.ResourceAccessException;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@PostgreSqlIntegrationTest
class ReleaseSyncIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 900);
    private static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Seoul"));

    @MockitoBean
    private ItunesClient itunesClient;
    @MockitoBean
    private AppleChartClient chartClient;

    @Autowired
    private ReleaseSyncService releaseSyncService;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final Map<Long, String> otherAlbumStatuses = new HashMap<>();
    private final Map<Long, Timestamp> otherArtistChecks = new HashMap<>();
    private final List<Long> userIds = new ArrayList<>();
    private final List<Long> artistIds = new ArrayList<>();
    private final List<Long> collectionIds = new ArrayList<>();
    private final List<Long> trackIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        reset(itunesClient, chartClient);
        when(chartClient.fetch(anyString(), eq(ChartType.ALBUMS), anyInt()))
                .thenReturn(new ChartFeed(LocalDateTime.now(), List.of()));
        // 다른 테스트가 남긴 앨범·아티스트가 채우기와 순회 대상에 끼어들지 않게 이번 테스트 동안만 뺌
        jdbcTemplate.query("select id, catalog_status from albums where catalog_status <> 'REMOVED'",
                rs -> {
                    otherAlbumStatuses.put(rs.getLong("id"), rs.getString("catalog_status"));
                });
        jdbcTemplate.update("update albums set catalog_status = 'REMOVED' where catalog_status <> 'REMOVED'");
        jdbcTemplate.query("select id, releases_checked_at from artists",
                rs -> {
                    otherArtistChecks.put(rs.getLong("id"), rs.getTimestamp("releases_checked_at"));
                });
        jdbcTemplate.update("update artists set releases_checked_at = now()");
    }

    @AfterEach
    void tearDown() {
        userIds.forEach(id -> jdbcTemplate.update("delete from reviews where user_id = ?", id));
        userIds.forEach(id -> jdbcTemplate.update("delete from users where id = ?", id));
        trackIds.forEach(id -> jdbcTemplate.update("delete from songs where itunes_track_id = ?", id));
        collectionIds.forEach(id -> jdbcTemplate.update("delete from albums where itunes_collection_id = ?", id));
        artistIds.forEach(id -> jdbcTemplate.update("delete from artists where id = ?", id));
        otherAlbumStatuses.forEach((id, status) ->
                jdbcTemplate.update("update albums set catalog_status = ? where id = ?", status, id));
        otherArtistChecks.forEach((id, checkedAt) ->
                jdbcTemplate.update("update artists set releases_checked_at = ? where id = ?", checkedAt, id));
        otherAlbumStatuses.clear();
        otherArtistChecks.clear();
        userIds.clear();
        artistIds.clear();
        collectionIds.clear();
        trackIds.clear();
    }

    @Test
    void 앨범_차트의_최근_발매만_그_국가_스토어로_조회해_lookup_이름으로_저장한다() {
        long recent = newCollectionId();
        long old = newCollectionId();
        long future = newCollectionId();
        long stored = newCollectionId();
        Album existing = newAlbum(stored, null, "이미 있는 앨범");
        albumRepository.saveAndFlush(existing);
        when(chartClient.fetch(eq("KR"), eq(ChartType.ALBUMS), anyInt())).thenReturn(new ChartFeed(LocalDateTime.now(),
                List.of(feedEntry(recent, "현지화된 이름", TODAY.minusDays(5)),
                        feedEntry(old, "오래된 앨범", TODAY.minusDays(100)),
                        feedEntry(future, "예약 판매", TODAY.plusDays(3)),
                        feedEntry(stored, "이미 있는 앨범", TODAY.minusDays(1)))));
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenReturn(List.of(
                collection(recent, 1L, "Localized Name - EP", TODAY.minusDays(5))));

        ReleaseSyncResult result = releaseSyncService.sync();

        assertThat(result.chartAdded()).isEqualTo(1);
        ArgumentCaptor<List<Long>> requested = ArgumentCaptor.captor();
        verify(itunesClient, times(1)).lookupMany(requested.capture(), eq("KR"));
        assertThat(requested.getValue()).containsExactly(recent);
        Album saved = albumRepository.findByItunesCollectionId(recent).orElseThrow();
        assertThat(saved.getTitle()).isEqualTo("Localized Name - EP");
        assertThat(saved.getRecordType()).isEqualTo(RecordType.EP);
        assertThat(saved.getReleaseDate()).isEqualTo(TODAY.minusDays(5));
        assertThat(albumRepository.findByItunesCollectionId(old)).isEmpty();
        assertThat(albumRepository.findByItunesCollectionId(future)).isEmpty();
    }

    @Test
    void 최근_리뷰가_있거나_차트에_든_아티스트만_확인하고_최근_발매만_저장한다() {
        Artist albumReviewed = saveArtist("앨범 리뷰");
        Artist songReviewed = saveArtist("곡 리뷰");
        Artist artistReviewed = saveArtist("아티스트 리뷰");
        Artist charted = saveArtist("차트");
        Artist idle = saveArtist("조용한 아티스트");
        Artist staleReview = saveArtist("옛 리뷰");
        Artist recentlyChecked = saveArtist("최근 확인");
        LocalDateTime checkedYesterday = LocalDateTime.now().minusDays(1).withNano(0);
        jdbcTemplate.update("update artists set releases_checked_at = ? where id = ?",
                Timestamp.valueOf(checkedYesterday), recentlyChecked.getId());
        long userId = saveUser();
        reviewAlbum(userId, albumReviewed, LocalDateTime.now().minusDays(10));
        reviewSong(userId, songReviewed, LocalDateTime.now().minusDays(20));
        reviewArtist(userId, artistReviewed, LocalDateTime.now().minusDays(1));
        reviewArtist(userId, recentlyChecked, LocalDateTime.now().minusDays(1));
        reviewArtist(userId, staleReview, LocalDateTime.now().minusDays(200));
        when(chartClient.fetch(eq("US"), eq(ChartType.ALBUMS), anyInt())).thenReturn(new ChartFeed(LocalDateTime.now(),
                List.of(new ChartFeedEntry(newCollectionId(), "옛 차트 앨범", "차트", null, null,
                        charted.getItunesArtistId(), TODAY.minusYears(3)))));
        Map<Long, List<Long>> releases = new HashMap<>();
        when(itunesClient.lookupRecentAlbums(anyList(), eq("KR"))).thenAnswer(invocation -> {
            List<Long> requested = invocation.getArgument(0);
            List<ItunesResultDto> results = new ArrayList<>();
            for (Long artistId : requested) {
                long recent = newCollectionId();
                releases.put(artistId, List.of(recent));
                results.add(collection(recent, artistId, "최근 " + artistId, TODAY.minusDays(10)));
                results.add(collection(newCollectionId(), artistId, "오래된 " + artistId, TODAY.minusDays(90)));
                results.add(collection(newCollectionId(), artistId, "예약 " + artistId, TODAY.plusDays(5)));
            }
            return results;
        });

        ReleaseSyncResult result = releaseSyncService.sync();

        ArgumentCaptor<List<Long>> requested = ArgumentCaptor.captor();
        verify(itunesClient, times(1)).lookupRecentAlbums(requested.capture(), eq("KR"));
        assertThat(requested.getValue()).containsExactlyInAnyOrder(albumReviewed.getItunesArtistId(),
                songReviewed.getItunesArtistId(), artistReviewed.getItunesArtistId(), charted.getItunesArtistId());
        assertThat(result.artistsChecked()).isEqualTo(4);
        assertThat(result.artistAdded()).isEqualTo(4);
        releases.values().forEach(ids ->
                assertThat(albumRepository.findByItunesCollectionId(ids.get(0))).isPresent());
        assertThat(albumRepository.findByItunesCollectionIdIn(collectionIds))
                .extracting(Album::getTitle)
                .noneMatch(title -> title.startsWith("오래된") || title.startsWith("예약"));
        assertThat(checkedAt(albumReviewed)).isNotNull();
        assertThat(checkedAt(charted)).isNotNull();
        assertThat(checkedAt(idle)).isNull();
        assertThat(checkedAt(staleReview)).isNull();
        assertThat(checkedAt(recentlyChecked)).isEqualTo(checkedYesterday);
    }

    @Test
    void 확인한_지_오래된_순_다음으로_최근_리뷰가_많은_순으로_고른다() {
        Artist checkedBefore = saveArtist("열흘 전 확인");
        Artist fewReviews = saveArtist("리뷰 하나");
        Artist manyReviews = saveArtist("리뷰 셋");
        jdbcTemplate.update("update artists set releases_checked_at = ? where id = ?",
                Timestamp.valueOf(LocalDateTime.now().minusDays(10)), checkedBefore.getId());
        reviewArtist(saveUser(), checkedBefore, LocalDateTime.now().minusDays(1));
        reviewArtist(saveUser(), fewReviews, LocalDateTime.now().minusDays(1));
        for (int i = 0; i < 3; i++) {
            reviewArtist(saveUser(), manyReviews, LocalDateTime.now().minusDays(1));
        }
        LocalDateTime now = LocalDateTime.now();

        List<Long> all = artistRepository.findReleaseCheckTargetIds(now.minusDays(3), now.minusDays(180),
                List.of(-1L), 10);
        List<Long> limited = artistRepository.findReleaseCheckTargetIds(now.minusDays(3), now.minusDays(180),
                List.of(-1L), 2);

        assertThat(all).containsExactly(manyReviews.getId(), fewReviews.getId(), checkedBefore.getId());
        assertThat(limited).containsExactly(manyReviews.getId(), fewReviews.getId());
    }

    @Test
    void 이미_있는_앨범은_덮어쓰지_않는다() {
        Artist artist = saveArtist("리뷰 받은 아티스트");
        long collectionId = newCollectionId();
        Album existing = newAlbum(collectionId, artist.getItunesArtistId(), "저장된 제목");
        existing.applyReviewStats(2, 3.5);
        albumRepository.saveAndFlush(existing);
        reviewArtist(saveUser(), artist, LocalDateTime.now().minusDays(1));
        when(itunesClient.lookupRecentAlbums(anyList(), eq("KR"))).thenReturn(List.of(
                collection(collectionId, artist.getItunesArtistId(), "새 제목", TODAY.minusDays(3))));

        ReleaseSyncResult result = releaseSyncService.sync();

        assertThat(result.artistAdded()).isZero();
        Album kept = albumRepository.findByItunesCollectionId(collectionId).orElseThrow();
        assertThat(kept.getTitle()).isEqualTo("저장된 제목");
        assertThat(kept.getReviewCount()).isEqualTo(2);
        assertThat(checkedAt(artist)).isNotNull();
    }

    @Test
    void 조회가_실패하면_아티스트_확인_시각을_남기지_않고_실행을_접는다() {
        Artist artist = saveArtist("리뷰 받은 아티스트");
        reviewArtist(saveUser(), artist, LocalDateTime.now().minusDays(1));
        when(itunesClient.lookupRecentAlbums(anyList(), eq("KR"))).thenThrow(new ResourceAccessException("timeout"));

        ReleaseSyncResult result = releaseSyncService.sync();

        assertThat(result.artistsChecked()).isZero();
        assertThat(checkedAt(artist)).isNull();
    }

    @Test
    void 피드_조회가_실패해도_아티스트_순회는_진행한다() {
        Artist artist = saveArtist("리뷰 받은 아티스트");
        reviewArtist(saveUser(), artist, LocalDateTime.now().minusDays(1));
        when(chartClient.fetch(anyString(), eq(ChartType.ALBUMS), anyInt()))
                .thenThrow(new ResourceAccessException("feed down"));
        when(itunesClient.lookupRecentAlbums(anyList(), eq("KR"))).thenReturn(List.of());

        ReleaseSyncResult result = releaseSyncService.sync();

        assertThat(result.artistsChecked()).isEqualTo(1);
        assertThat(checkedAt(artist)).isNotNull();
        verify(itunesClient, never()).lookupMany(anyList(), anyString());
    }

    private long newCollectionId() {
        long id = IDS.incrementAndGet();
        collectionIds.add(id);
        return id;
    }

    private Artist saveArtist(String name) {
        Artist artist = artistRepository.saveAndFlush(new Artist(IDS.incrementAndGet(), name));
        artistIds.add(artist.getId());
        return artist;
    }

    private long saveUser() {
        Long id = jdbcTemplate.queryForObject(
                "insert into users (username, password, created_at, signup_method) values (?, 'x', now(), 'PASSWORD') returning id", Long.class,
                "release-" + IDS.incrementAndGet());
        userIds.add(id);
        return id;
    }

    private void reviewAlbum(long userId, Artist artist, LocalDateTime createdAt) {
        Album album = albumRepository.saveAndFlush(newAlbum(newCollectionId(), artist.getItunesArtistId(), "리뷰한 앨범"));
        jdbcTemplate.update("insert into reviews (user_id, album_id, rating_half, created_at, like_count) "
                + "values (?, ?, 8, ?, 0)", userId, album.getId(), Timestamp.valueOf(createdAt));
    }

    private void reviewSong(long userId, Artist artist, LocalDateTime createdAt) {
        long trackId = IDS.incrementAndGet();
        trackIds.add(trackId);
        ItunesResultDto track = new ItunesResultDto();
        track.setTrackId(trackId);
        track.setTrackName("리뷰한 곡");
        track.setArtistName(artist.getName());
        track.setArtistId(artist.getItunesArtistId());
        Song song = songRepository.saveAndFlush(track.toSong());
        jdbcTemplate.update("insert into reviews (user_id, song_id, rating_half, created_at, like_count) "
                + "values (?, ?, 8, ?, 0)", userId, song.getId(), Timestamp.valueOf(createdAt));
    }

    private void reviewArtist(long userId, Artist artist, LocalDateTime createdAt) {
        jdbcTemplate.update("insert into reviews (user_id, artist_id, rating_half, created_at, like_count) "
                + "values (?, ?, 8, ?, 0)", userId, artist.getId(), Timestamp.valueOf(createdAt));
    }

    private LocalDateTime checkedAt(Artist artist) {
        Timestamp checkedAt = jdbcTemplate.queryForObject(
                "select releases_checked_at from artists where id = ?", Timestamp.class, artist.getId());
        return checkedAt == null ? null : checkedAt.toLocalDateTime().withNano(0);
    }

    private Album newAlbum(long collectionId, Long itunesArtistId, String title) {
        Album album = new Album();
        album.setItunesCollectionId(collectionId);
        album.setTitle(title);
        album.setArtist("가수");
        album.setItunesArtistId(itunesArtistId);
        album.setReleaseDate(TODAY.minusDays(30));
        album.setMetadataCheckedAt(LocalDateTime.now());
        return album;
    }

    private ChartFeedEntry feedEntry(long id, String name, LocalDate releaseDate) {
        return new ChartFeedEntry(id, name, "가수", null, null, null, releaseDate);
    }

    private ItunesResultDto collection(long collectionId, Long artistId, String name, LocalDate releaseDate) {
        ItunesResultDto result = new ItunesResultDto();
        result.setWrapperType("collection");
        result.setCollectionId(collectionId);
        result.setCollectionName(name);
        result.setArtistId(artistId);
        result.setArtistName("가수");
        result.setReleaseDate(releaseDate + "T07:00:00Z");
        result.setCollectionViewUrl("https://music.apple.com/kr/album/x/" + collectionId);
        collectionIds.add(collectionId);
        return result;
    }
}
