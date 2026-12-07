package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.RecordType;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.AlbumReleaseBackfillService.BackfillResult;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.ResourceAccessException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@PostgreSqlIntegrationTest
class AlbumReleaseBackfillIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 700);
    // 다른 테스트가 남긴 앨범보다 항상 오래된 확인 시각이라 채우기 순서에서 앞에 섬
    private static final LocalDateTime LONG_AGO = LocalDateTime.of(2000, 1, 1, 0, 0);

    @MockitoBean
    private ItunesClient itunesClient;

    @Autowired
    private AlbumReleaseBackfillService backfillService;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final Map<Long, String> otherStatuses = new HashMap<>();

    @BeforeEach
    void setUp() {
        reset(itunesClient);
        // 다른 테스트가 남긴 앨범이 후보에 끼어들지 않게 이번 테스트 동안만 후보에서 뺌
        jdbcTemplate.query("select id, catalog_status from albums where catalog_status <> 'REMOVED'",
                rs -> {
                    otherStatuses.put(rs.getLong("id"), rs.getString("catalog_status"));
                });
        jdbcTemplate.update("update albums set catalog_status = 'REMOVED' where catalog_status <> 'REMOVED'");
    }

    @AfterEach
    void tearDown() {
        otherStatuses.forEach((id, status) ->
                jdbcTemplate.update("update albums set catalog_status = ? where id = ?", status, id));
        otherStatuses.clear();
    }

    @Test
    void 발매일이_빈_앨범은_발매일과_형태를_채우고_리뷰_통계와_다른_정보는_그대로_둔다() {
        Album ep = saveOld(newId(), "KR", "옛 제목 - EP");
        ep.applyReviewStats(3, 4.0);
        albumRepository.saveAndFlush(ep);
        Album gone = saveOld(newId(), "KR", "사라진 앨범");
        ItunesResultDto fresh = collection(ep.getItunesCollectionId(), "새 제목 - EP", "2026-11-27T08:00:00Z");
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenReturn(List.of(fresh));

        BackfillResult result = backfillService.fill(5);

        assertThat(result.calls()).isEqualTo(1);
        assertThat(result.filled()).isEqualTo(1);
        Album filled = reload(ep);
        assertThat(filled.getReleaseDate()).isEqualTo(LocalDate.of(2026, 11, 27));
        assertThat(filled.getRecordType()).isEqualTo(RecordType.EP);
        assertThat(filled.getReleaseYear()).isEqualTo(2019);
        assertThat(filled.getTitle()).isEqualTo("옛 제목 - EP");
        assertThat(filled.getReviewCount()).isEqualTo(3);
        assertThat(filled.getAverageRating()).isEqualTo(4.0);
        assertThat(filled.getMetadataCheckedAt()).isAfter(LONG_AGO);
        // 찾지 못한 앨범은 상태를 바꾸지 않고 확인 시각만 남김
        Album missing = reload(gone);
        assertThat(missing.getReleaseDate()).isNull();
        assertThat(missing.getCatalogStatus()).isEqualTo(CatalogStatus.ACTIVE);
        assertThat(missing.getMetadataCheckedAt()).isAfter(LONG_AGO);
    }

    @Test
    void 찾지_못한_앨범은_재조회_간격이_지나기_전에는_다시_조회하지_않는다() {
        saveOld(newId(), "KR", "사라진 앨범");
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenReturn(List.of());

        backfillService.fill(5);
        BackfillResult second = backfillService.fill(5);

        assertThat(second.calls()).isZero();
        verify(itunesClient, times(1)).lookupMany(anyList(), eq("KR"));
    }

    @Test
    void 발매일이_있거나_스토어에_없는_앨범은_대상이_아니다() {
        Album dated = newAlbum(newId(), "KR", "이미 채움");
        dated.setReleaseDate(LocalDate.of(2020, 1, 1));
        albumRepository.saveAndFlush(dated);
        Album unavailable = newAlbum(newId(), "KR", "내려간 앨범");
        unavailable.setCatalogStatus(CatalogStatus.UNAVAILABLE);
        albumRepository.saveAndFlush(unavailable);

        BackfillResult result = backfillService.fill(5);

        assertThat(result.calls()).isZero();
        verify(itunesClient, never()).lookupMany(anyList(), any());
    }

    @Test
    void 스토어를_모르는_앨범은_기본_스토어에_없으면_KR_스토어에서_한_번_더_찾는다() {
        Album unknownStore = saveOld(newId(), null, "국내 앨범");
        when(itunesClient.lookupMany(anyList(), isNull())).thenReturn(List.of());
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenReturn(List.of(
                collection(unknownStore.getItunesCollectionId(), "국내 앨범 - Single", "2026-10-01T00:00:00Z")));

        BackfillResult result = backfillService.fill(5);

        assertThat(result.calls()).isEqualTo(2);
        assertThat(reload(unknownStore).getRecordType()).isEqualTo(RecordType.SINGLE);
        assertThat(reload(unknownStore).getReleaseDate()).isEqualTo(LocalDate.of(2026, 10, 1));
    }

    @Test
    void 조회가_실패하면_아무것도_바꾸지_않고_실행을_접는다() {
        Album album = saveOld(newId(), "KR", "앨범");
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenThrow(new ResourceAccessException("timeout"));

        BackfillResult result = backfillService.fill(5);

        assertThat(result.calls()).isEqualTo(1);
        assertThat(result.filled()).isZero();
        assertThat(reload(album).getMetadataCheckedAt()).isEqualTo(LONG_AGO);
    }

    @Test
    void 호출_상한을_넘지_않고_오래_확인하지_않은_앨범부터_50개씩_조회한다() {
        long[] ids = LongStream.generate(IDS::incrementAndGet).limit(120).toArray();
        for (int i = 0; i < ids.length; i++) {
            Album album = newAlbum(ids[i], "KR", "앨범 " + i);
            album.setMetadataCheckedAt(LONG_AGO.plusMinutes(i));
            albumRepository.save(album);
        }
        albumRepository.flush();
        when(itunesClient.lookupMany(anyList(), eq("KR"))).thenAnswer(invocation -> {
            List<Long> batch = invocation.getArgument(0);
            return batch.stream().map(id -> collection(id, "앨범", "2026-01-02T00:00:00Z")).toList();
        });

        BackfillResult result = backfillService.fill(2);

        assertThat(result.calls()).isEqualTo(2);
        assertThat(result.filled()).isEqualTo(100);
        assertThat(albumRepository.findByItunesCollectionId(ids[0]).orElseThrow().getReleaseDate()).isNotNull();
        assertThat(albumRepository.findByItunesCollectionId(ids[119]).orElseThrow().getReleaseDate()).isNull();
    }

    @Test
    void 호출_상한이_0이면_조회하지_않는다() {
        saveOld(newId(), "KR", "앨범");

        assertThat(backfillService.fill(0).calls()).isZero();
        verify(itunesClient, never()).lookupMany(anyList(), any());
    }

    private Album reload(Album album) {
        return albumRepository.findByItunesCollectionId(album.getItunesCollectionId()).orElseThrow();
    }

    private long newId() {
        return IDS.incrementAndGet();
    }

    // 발매 연도만 아는 옛 행 흉내. store가 null이면 스토어를 모르는 앨범
    private Album saveOld(long collectionId, String store, String title) {
        return albumRepository.saveAndFlush(newAlbum(collectionId, store, title));
    }

    private Album newAlbum(long collectionId, String store, String title) {
        Album album = new Album();
        album.setItunesCollectionId(collectionId);
        album.setTitle(title);
        album.setArtist("가수");
        album.setReleaseYear(2019);
        album.setStoreCountry(store);
        album.setMetadataCheckedAt(LONG_AGO);
        return album;
    }

    private ItunesResultDto collection(long id, String name, String releaseDate) {
        ItunesResultDto result = new ItunesResultDto();
        result.setWrapperType("collection");
        result.setCollectionId(id);
        result.setCollectionName(name);
        result.setArtistName("가수");
        result.setReleaseDate(releaseDate);
        result.setCollectionViewUrl("https://music.apple.com/kr/album/x/" + id);
        return result;
    }
}
