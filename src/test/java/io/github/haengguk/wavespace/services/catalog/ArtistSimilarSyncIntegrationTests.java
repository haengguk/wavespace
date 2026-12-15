package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.ArtistSimilar;
import io.github.haengguk.wavespace.models.MbidSource;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ArtistSimilarRepository;
import io.github.haengguk.wavespace.services.catalog.ItunesArtistResolver.Resolved;
import io.github.haengguk.wavespace.services.catalog.ListenBrainzClient.SimilarArtist;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.ResourceAccessException;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// 만든 아티스트만 지우고 비슷한 아티스트 행은 외래 키로 함께 삭제
@PostgreSqlIntegrationTest
class ArtistSimilarSyncIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 500);

    @MockitoBean
    private ListenBrainzClient listenBrainzClient;
    @MockitoBean
    private MusicBrainzClient musicBrainzClient;
    @MockitoBean
    private ItunesArtistResolver artistResolver;
    @MockitoBean
    private ArtistImageOnDemandService imageOnDemand;

    @Autowired
    private ArtistSimilarSyncService syncService;
    @Autowired
    private ArtistRegistrar artistRegistrar;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ArtistSimilarRepository similarRepository;
    @Autowired
    private NamedParameterJdbcTemplate jdbcTemplate;

    private final List<Long> itunesArtistIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        reset(listenBrainzClient, musicBrainzClient, artistResolver, imageOnDemand);
        when(listenBrainzClient.configured()).thenReturn(true);
        when(musicBrainzClient.configured()).thenReturn(true);
        when(musicBrainzClient.findAppleMusicArtistIds(anyString())).thenReturn(List.of());
    }

    @AfterEach
    void tearDown() {
        if (!itunesArtistIds.isEmpty()) {
            jdbcTemplate.update("DELETE FROM artists WHERE itunes_artist_id IN (:ids)", Map.of("ids", itunesArtistIds));
        }
    }

    @Test
    void 아는_MBID는_외부_호출_없이_연결하고_모르는_MBID는_Apple_Music_링크로_등록한다() {
        Artist main = artist("기준 가수", mbid());
        Artist known = artist("아는 가수", mbid());
        String newMbid = mbid();
        String noLinkMbid = mbid();
        long newItunesId = newId();
        when(listenBrainzClient.findSimilarArtists(main.getMusicbrainzId())).thenReturn(List.of(
                new SimilarArtist(known.getMusicbrainzId(), "Known", 90),
                new SimilarArtist(newMbid, "New Singer", 80),
                new SimilarArtist(noLinkMbid, "No Link", 70)));
        when(musicBrainzClient.findAppleMusicArtistIds(newMbid)).thenReturn(List.of(newItunesId));
        when(artistResolver.registerFromItunes("New Singer", newItunesId)).thenAnswer(invocation -> {
            artistRegistrar.registerArtist(newItunesId, "새 가수");
            return Optional.of(new Resolved(newItunesId, true));
        });

        assertThat(syncService.syncArtist(main.getId())).isTrue();

        verify(musicBrainzClient, never()).findAppleMusicArtistIds(known.getMusicbrainzId());
        verify(musicBrainzClient).findAppleMusicArtistIds(noLinkMbid);
        List<ArtistSimilar> linked = similarRepository.findLinkedByArtistId(main.getId(), PageRequest.of(0, 10));
        assertThat(linked).extracting(similar -> similar.getSimilarArtist().getName())
                .containsExactly("아는 가수", "새 가수");
        assertThat(linked).extracting(ArtistSimilar::getPosition).containsExactly((short) 1, (short) 2);
        assertThat(rowCount(main)).isEqualTo(3);

        Artist reloaded = artistRepository.findById(main.getId()).orElseThrow();
        assertThat(reloaded.getSimilarStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(reloaded.getSimilarCheckedAt()).isNotNull();
        Artist registered = artistRepository.findByItunesArtistId(newItunesId).orElseThrow();
        assertThat(registered.getMusicbrainzId()).isEqualTo(newMbid);
        assertThat(registered.getMbidSource()).isEqualTo(MbidSource.MUSICBRAINZ_URL);
        // 사진을 아직 모르는 연결 대상은 사진 즉시 수집으로
        verify(imageOnDemand, times(2)).requestLinked(any(Artist.class));
        verify(imageOnDemand, never()).request(any(Artist.class));
    }

    @Test
    void 새_아티스트를_등록할_때마다_iTunes_호출_간격을_다시_묻는다() {
        Artist main = artist("기준 가수", mbid());
        Artist known = artist("아는 가수", mbid());
        String firstMbid = mbid();
        String secondMbid = mbid();
        when(listenBrainzClient.findSimilarArtists(main.getMusicbrainzId())).thenReturn(List.of(
                new SimilarArtist(known.getMusicbrainzId(), "Known", 90),
                new SimilarArtist(firstMbid, "First", 80),
                new SimilarArtist(secondMbid, "Second", 70)));
        when(musicBrainzClient.findAppleMusicArtistIds(firstMbid)).thenReturn(List.of(newId()));
        when(musicBrainzClient.findAppleMusicArtistIds(secondMbid)).thenReturn(List.of(newId()));
        when(artistResolver.registerFromItunes(anyString(), any())).thenReturn(Optional.empty());
        AtomicInteger asked = new AtomicInteger();

        assertThat(syncService.syncArtist(main.getId(), () -> {
            asked.incrementAndGet();
            return Duration.ZERO;
        })).isTrue();

        assertThat(asked).hasValue(2);
        verify(artistResolver, times(2)).registerFromItunes(anyString(), any());
    }

    @Test
    void 열_명이_연결되면_더_부르지_않고_자기_자신은_연결하지_않는다() {
        Artist main = artist("기준 가수", mbid());
        String selfLinkMbid = mbid();
        List<SimilarArtist> similars = new ArrayList<>();
        similars.add(new SimilarArtist(selfLinkMbid, "Self Alias", 100));
        for (int i = 0; i < 10; i++) {
            Artist known = artist("아는 가수 " + i, mbid());
            similars.add(new SimilarArtist(known.getMusicbrainzId(), "Known " + i, 90 - i));
        }
        String lastMbid = mbid();
        similars.add(new SimilarArtist(lastMbid, "Last", 1));
        when(listenBrainzClient.findSimilarArtists(main.getMusicbrainzId())).thenReturn(similars);
        when(musicBrainzClient.findAppleMusicArtistIds(selfLinkMbid)).thenReturn(List.of(main.getItunesArtistId()));

        syncService.syncArtist(main.getId());

        verify(musicBrainzClient, never()).findAppleMusicArtistIds(lastMbid);
        verify(artistResolver, never()).registerFromItunes(anyString(), any());
        List<ArtistSimilar> linked = similarRepository.findLinkedByArtistId(main.getId(), PageRequest.of(0, 20));
        assertThat(linked).hasSize(10);
        assertThat(linked).extracting(similar -> similar.getSimilarArtist().getId()).doesNotContain(main.getId());
        assertThat(artistRepository.findById(main.getId()).orElseThrow().getMusicbrainzId())
                .isEqualTo(main.getMusicbrainzId());
        assertThat(rowCount(main)).isEqualTo(12);
    }

    @Test
    void ListenBrainz가_실패하면_기존_목록과_상태를_그대로_둔다() {
        Artist main = artist("기준 가수", mbid());
        Artist known = artist("아는 가수", mbid());
        when(listenBrainzClient.findSimilarArtists(main.getMusicbrainzId()))
                .thenReturn(List.of(new SimilarArtist(known.getMusicbrainzId(), "Known", 90)));
        syncService.syncArtist(main.getId());
        LocalDateTime firstCheck = artistRepository.findById(main.getId()).orElseThrow().getSimilarCheckedAt();

        when(listenBrainzClient.findSimilarArtists(main.getMusicbrainzId()))
                .thenThrow(new ResourceAccessException("시간 초과"));

        assertThat(syncService.syncArtist(main.getId())).isFalse();
        Artist reloaded = artistRepository.findById(main.getId()).orElseThrow();
        assertThat(reloaded.getSimilarStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(reloaded.getSimilarCheckedAt()).isEqualTo(firstCheck);
        assertThat(rowCount(main)).isEqualTo(1);
    }

    @Test
    void MBID를_확인하기_전에는_기다리고_없다고_확인되면_호출_없이_NONE() {
        Artist main = artist("MBID 없는 가수", null);

        assertThat(syncService.needsCollection(main, LocalDateTime.now())).isFalse();
        assertThat(syncService.syncArtist(main.getId())).isFalse();
        assertThat(artistRepository.findById(main.getId()).orElseThrow().getSimilarStatus())
                .isEqualTo(ArtistImageStatus.PENDING);

        jdbcTemplate.update("UPDATE artists SET mbid_checked_at = now() WHERE id = :id", Map.of("id", main.getId()));
        Artist checked = artistRepository.findById(main.getId()).orElseThrow();
        assertThat(syncService.needsCollection(checked, LocalDateTime.now())).isTrue();
        assertThat(syncService.syncArtist(main.getId())).isTrue();

        Artist reloaded = artistRepository.findById(main.getId()).orElseThrow();
        assertThat(reloaded.getSimilarStatus()).isEqualTo(ArtistImageStatus.NONE);
        assertThat(syncService.needsCollection(reloaded, LocalDateTime.now())).isFalse();
        assertThat(syncService.needsCollection(reloaded, LocalDateTime.now().plusDays(15))).isTrue();
        verify(listenBrainzClient, never()).findSimilarArtists(anyString());
    }

    @Test
    void MusicBrainz가_실패하면_남은_링크_조회를_멈추고_이름은_저장한다() {
        Artist main = artist("기준 가수", mbid());
        String first = mbid();
        String second = mbid();
        when(listenBrainzClient.findSimilarArtists(main.getMusicbrainzId())).thenReturn(List.of(
                new SimilarArtist(first, "First", 90),
                new SimilarArtist(second, "Second", 80)));
        when(musicBrainzClient.findAppleMusicArtistIds(first)).thenThrow(new ResourceAccessException("시간 초과"));

        assertThat(syncService.syncArtist(main.getId())).isTrue();

        verify(musicBrainzClient, never()).findAppleMusicArtistIds(second);
        assertThat(rowCount(main)).isEqualTo(2);
        assertThat(similarRepository.findLinkedByArtistId(main.getId(), PageRequest.of(0, 10))).isEmpty();
        assertThat(artistRepository.findById(main.getId()).orElseThrow().getSimilarStatus())
                .isEqualTo(ArtistImageStatus.FOUND);
    }

    private Artist artist(String name, String mbid) {
        Artist artist = new Artist(newId(), name);
        if (mbid != null) {
            artist.recordMusicbrainzId(mbid, MbidSource.WIKIDATA, LocalDateTime.now());
        }
        return artistRepository.saveAndFlush(artist);
    }

    private long rowCount(Artist artist) {
        return jdbcTemplate.queryForObject("SELECT count(*) FROM artist_similars WHERE artist_id = :id",
                Map.of("id", artist.getId()), Long.class);
    }

    private long newId() {
        long id = IDS.incrementAndGet();
        itunesArtistIds.add(id);
        return id;
    }

    private static String mbid() {
        return UUID.randomUUID().toString();
    }
}
