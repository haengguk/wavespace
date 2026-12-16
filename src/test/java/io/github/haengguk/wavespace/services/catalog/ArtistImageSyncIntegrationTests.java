package io.github.haengguk.wavespace.services.catalog;

import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistAlias;
import io.github.haengguk.wavespace.models.ArtistAliasSource;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.ArtistInfoKind;
import io.github.haengguk.wavespace.models.ArtistMediaSource;
import io.github.haengguk.wavespace.models.DatePrecision;
import io.github.haengguk.wavespace.models.MbidSource;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.ArtistAliasRepository;
import io.github.haengguk.wavespace.repositories.ArtistRelationRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistImageSyncService.SyncResult;
import io.github.haengguk.wavespace.services.catalog.FanartTvClient.ArtistImages;
import io.github.haengguk.wavespace.services.catalog.MusicBrainzClient.ArtistCandidate;
import io.github.haengguk.wavespace.services.catalog.WikidataInfoParser.InfoClaims;
import io.github.haengguk.wavespace.services.catalog.WikidataInfoParser.RelatedEntity;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient.CommonsFile;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient.WikidataEntity;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@PostgreSqlIntegrationTest
class ArtistImageSyncIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 300);
    private static final String CC_BY_SA = "CC BY-SA 4.0";
    private static final String MBID_A = "0d79fe8e-ba27-4859-bb8c-2f255f346853";
    private static final String MBID_B = "d166e0c0-a3f8-4944-a236-dee286866945";
    private static final String THUMB = "https://assets.fanart.tv/fanart/music/" + MBID_A + "/artistthumb/a.jpg";
    private static final String BACKGROUND = "https://assets.fanart.tv/fanart/music/" + MBID_A
            + "/artistbackground/b.jpg";

    @MockitoBean
    private WikimediaClient wikimediaClient;
    @MockitoBean
    private MusicBrainzClient musicBrainzClient;
    @MockitoBean
    private FanartTvClient fanartClient;

    @Autowired
    private ArtistImageSyncService syncService;
    @Autowired
    private ArtistRegistrar artistRegistrar;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ArtistAliasRepository artistAliasRepository;
    @Autowired
    private ArtistRelationRepository artistRelationRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void setUp() {
        reset(wikimediaClient, musicBrainzClient, fanartClient);
        when(musicBrainzClient.configured()).thenReturn(true);
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl(anyString(), anyLong())).thenReturn(List.of());
        // 다른 테스트의 곡이 후보에 끼어들지 않게 지금 있는 아티스트를 모두 등록하고 확인한 것으로 돌려 둔다.
        artistRegistrar.registerNewArtists(100_000);
        jdbcTemplate.update("""
                update artists set image_status = 'NONE', image_checked_at = now(), mbid_checked_at = now(),
                    banner_status = 'NONE', banner_checked_at = now(), fanart_status = 'NONE', fanart_checked_at = now(),
                    info_status = 'NONE', info_checked_at = now()
                """);
    }

    @Test
    void 곡에_있는_새_아티스트를_등록하고_허용된_라이선스_사진을_저장한다() {
        long artistId = newId();
        saveSong(artistId, "새 가수 " + artistId);
        stubPhoto(artistId, "Q" + artistId, "Photo one.jpg", "김사진", CC_BY_SA);

        SyncResult result = syncService.syncImages();

        assertThat(result.found()).isEqualTo(1);
        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getName()).isEqualTo("새 가수 " + artistId);
        assertThat(artist.getImageStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(artist.getWikidataId()).isEqualTo("Q" + artistId);
        assertThat(artist.getImageFile()).isEqualTo("Photo one.jpg");
        assertThat(artist.getImageAuthor()).isEqualTo("김사진");
        assertThat(artist.getImageLicense()).isEqualTo(CC_BY_SA);
        assertThat(artist.getImageLicenseUrl()).isEqualTo("https://creativecommons.org/licenses/by-sa/4.0");
        assertThat(artist.getImageCheckedAt()).isNotNull();
    }

    @Test
    void 허용되지_않는_라이선스는_사진을_쓰지_않는다() {
        long artistId = newId();
        saveSong(artistId, "비허용 " + artistId);
        stubPhoto(artistId, "Q" + artistId, "NC photo.jpg", "작성자", "CC BY-NC 4.0");

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getImageStatus()).isEqualTo(ArtistImageStatus.NONE);
        assertThat(artist.getImageFile()).isNull();
        assertThat(artist.getWikidataId()).isEqualTo("Q" + artistId);
    }

    @Test
    void 저작자_표시가_필요한데_작성자를_모르면_쓰지_않는다() {
        long artistId = newId();
        saveSong(artistId, "작성자 없음 " + artistId);
        stubPhoto(artistId, "Q" + artistId, "Anonymous.jpg", "", CC_BY_SA);

        syncService.syncImages();

        assertThat(artistRepository.findByItunesArtistId(artistId).orElseThrow().getImageStatus())
                .isEqualTo(ArtistImageStatus.NONE);
    }

    @Test
    void 작성자를_몰라도_CC0는_쓴다() {
        long artistId = newId();
        saveSong(artistId, "CC0 " + artistId);
        stubPhoto(artistId, "Q" + artistId, "Free.jpg", "", "CC0");

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getImageStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(artist.getImageAuthor()).isNull();
    }

    @Test
    void ID가_위키데이터에_연결되지_않은_아티스트는_이름으로_찾지_않고_없음으로_둔다() {
        long artistId = newId();
        saveSong(artistId, "연결 없음 " + artistId);
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.empty());

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getImageStatus()).isEqualTo(ArtistImageStatus.NONE);
        assertThat(artist.getWikidataId()).isNull();
        verify(wikimediaClient, never()).findEntity(anyString());
        verify(wikimediaClient, never()).findFileLicense(anyString());
    }

    @Test
    void Apple_Music_ID로_못_찾으면_MBID로_위키데이터를_찾아_사진_배경_정보_별칭을_저장한다() {
        long artistId = newId();
        String name = "Say Sue Me " + artistId;
        String item = "Q" + artistId;
        saveSong(artistId, name);
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("us", artistId)).thenReturn(List.of(MBID_A));
        when(wikimediaClient.findItemByMusicbrainzId(MBID_A)).thenReturn(Optional.of(item));
        when(wikimediaClient.findEntity(item)).thenReturn(Optional.of(new WikidataEntity(item, "Band.jpg",
                List.of(MBID_A), List.of("세이수미 " + artistId, name), List.of(), List.of(), null, "Stage.jpg")));
        when(wikimediaClient.findFileLicense("Band.jpg")).thenReturn(Optional.of(photo("Band.jpg", 800, 1000)));
        when(wikimediaClient.findFileLicense("Stage.jpg")).thenReturn(Optional.of(photo("Stage.jpg", 4000, 1500)));

        SyncResult result = syncService.syncImages();

        assertThat(result.found()).isEqualTo(1);
        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getWikidataId()).isEqualTo(item);
        assertThat(artist.getImageFile()).isEqualTo("Band.jpg");
        assertThat(artist.getBannerFile()).isEqualTo("Stage.jpg");
        assertThat(artist.getInfoStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(artist.getMusicbrainzId()).isEqualTo(MBID_A);
        assertThat(artist.getMbidSource()).isEqualTo(MbidSource.MUSICBRAINZ_URL);
        assertThat(aliasesOf(artist)).anyMatch(alias -> alias.startsWith("세이수미 " + artistId + ":"));
    }

    @Test
    void MBID로_찾은_항목의_이름이_다르면_남의_사진과_정보를_쓰지_않는다() {
        long artistId = newId();
        saveSong(artistId, "Lainey Wilson & John Mayer");
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("us", artistId)).thenReturn(List.of(MBID_A));
        when(wikimediaClient.findItemByMusicbrainzId(MBID_A)).thenReturn(Optional.of("Q1"));
        when(wikimediaClient.findEntity("Q1")).thenReturn(Optional.of(new WikidataEntity("Q1", "Lainey.jpg",
                List.of(MBID_A), List.of("레이니 윌슨", "Lainey Wilson"), List.of("Lainey Denay Wilson"), List.of(),
                null, null)));

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getWikidataId()).isNull();
        assertThat(artist.getImageStatus()).isEqualTo(ArtistImageStatus.NONE);
        assertThat(artist.getInfoStatus()).isEqualTo(ArtistImageStatus.NONE);
        assertThat(aliasesOf(artist)).hasSize(1);
        verify(wikimediaClient, never()).findFileLicense(anyString());
    }

    @Test
    void 별칭이_같아도_같은_아티스트로_본다() {
        long artistId = newId();
        saveSong(artistId, "Yerin Baek");
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("us", artistId)).thenReturn(List.of(MBID_A));
        when(wikimediaClient.findItemByMusicbrainzId(MBID_A)).thenReturn(Optional.of("Q2"));
        when(wikimediaClient.findEntity("Q2")).thenReturn(Optional.of(new WikidataEntity("Q2", null, List.of(MBID_A),
                List.of("백예린", "Baek Ye-rin"), List.of("Yerin Baek"), List.of(), null, null)));

        syncService.syncImages();

        assertThat(artistRepository.findByItunesArtistId(artistId).orElseThrow().getWikidataId()).isEqualTo("Q2");
    }

    @Test
    void Apple_Music_ID로_항목을_찾았거나_MBID를_모르면_MBID로_다시_찾지_않는다() {
        long linked = newId();
        long unknown = newId();
        saveSong(linked, "연결된 가수 " + linked);
        saveSong(unknown, "모르는 가수 " + unknown);
        when(wikimediaClient.findItemByAppleMusicArtistId(linked)).thenReturn(Optional.of("Q" + linked));
        when(wikimediaClient.findEntity("Q" + linked)).thenReturn(Optional.of(entity("Q" + linked, null,
                List.of(MBID_A))));

        syncService.syncImages();

        verify(wikimediaClient, never()).findItemByMusicbrainzId(anyString());
    }

    @Test
    void 즉시_수집에서_Fanart_tv_사진이_있으면_MBID로_찾는_일은_2차로_미룬다() {
        when(fanartClient.configured()).thenReturn(true);
        Artist artist = savedArtist(ArtistImageStatus.PENDING, null);
        long itunesId = artist.getItunesArtistId();
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("us", itunesId)).thenReturn(List.of(MBID_A));
        when(fanartClient.findArtistImages(MBID_A)).thenReturn(new ArtistImages(THUMB, null));
        AtomicReference<Artist> duringSecond = new AtomicReference<>();
        when(wikimediaClient.findItemByMusicbrainzId(MBID_A)).thenAnswer(invocation -> {
            duringSecond.set(artistRepository.findById(artist.getId()).orElseThrow());
            return Optional.of("Q3");
        });
        when(wikimediaClient.findEntity("Q3")).thenReturn(Optional.of(new WikidataEntity("Q3", "Band.jpg",
                List.of(MBID_A), List.of(artist.getName()), List.of(), List.of(), null, null)));
        when(wikimediaClient.findFileLicense("Band.jpg")).thenReturn(Optional.of(photo("Band.jpg", 800, 1000)));

        assertThat(syncService.syncArtist(artist.getId())).isTrue();

        assertThat(duringSecond.get().getFanartThumbUrl()).isEqualTo(THUMB);
        Artist reloaded = artistRepository.findById(artist.getId()).orElseThrow();
        assertThat(reloaded.getWikidataId()).isEqualTo("Q3");
        assertThat(reloaded.getImageFile()).isEqualTo("Band.jpg");
        assertThat(reloaded.getInfoStatus()).isEqualTo(ArtistImageStatus.FOUND);
        verify(wikimediaClient, times(1)).findItemByMusicbrainzId(MBID_A);
    }

    @Test
    void 항목은_있지만_사진_속성이_없으면_파일_라이선스는_묻지_않는다() {
        long artistId = newId();
        saveSong(artistId, "사진 없음 " + artistId);
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.of("Q42"));
        when(wikimediaClient.findEntity("Q42")).thenReturn(Optional.of(entity("Q42", null, List.of())));

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getImageStatus()).isEqualTo(ArtistImageStatus.NONE);
        assertThat(artist.getWikidataId()).isEqualTo("Q42");
        verify(wikimediaClient, never()).findFileLicense(anyString());
    }

    @Test
    void 호출_제한을_받으면_더_부르지_않고_접으며_상태를_바꾸지_않는다() {
        long first = newId();
        long second = newId();
        saveSong(first, "제한 하나 " + first);
        saveSong(second, "제한 둘 " + second);
        when(wikimediaClient.findItemByAppleMusicArtistId(anyLong())).thenThrow(HttpClientErrorException.create(
                HttpStatus.TOO_MANY_REQUESTS, "Too Many Requests", new HttpHeaders(), new byte[0], null));

        SyncResult result = syncService.syncImages();

        assertThat(result.checked()).isZero();
        verify(wikimediaClient, times(1)).findItemByAppleMusicArtistId(anyLong());
        assertThat(artistRepository.findByItunesArtistId(first).orElseThrow().getImageStatus())
                .isEqualTo(ArtistImageStatus.PENDING);
        assertThat(artistRepository.findByItunesArtistId(second).orElseThrow().getImageStatus())
                .isEqualTo(ArtistImageStatus.PENDING);
    }

    @Test
    void 사진을_찾은_아티스트는_30일_없음은_14일이_지나야_다시_본다() {
        Artist foundRecent = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(29));
        Artist foundStale = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(31));
        Artist noneRecent = savedArtist(ArtistImageStatus.NONE, LocalDateTime.now().minusDays(13));
        Artist noneStale = savedArtist(ArtistImageStatus.NONE, LocalDateTime.now().minusDays(15));
        when(wikimediaClient.findItemByAppleMusicArtistId(anyLong())).thenReturn(Optional.empty());

        syncService.syncImages();

        verify(wikimediaClient, never()).findItemByAppleMusicArtistId(foundRecent.getItunesArtistId());
        verify(wikimediaClient, never()).findItemByAppleMusicArtistId(noneRecent.getItunesArtistId());
        verify(wikimediaClient).findItemByAppleMusicArtistId(foundStale.getItunesArtistId());
        verify(wikimediaClient).findItemByAppleMusicArtistId(noneStale.getItunesArtistId());
    }

    @Test
    void 재검사에서_사진이_사라졌거나_라이선스가_바뀌면_저장한_사진을_지운다() {
        Artist artist = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(40));
        artist.applyFoundImage("Q7", "Old.jpg", "누군가", CC_BY_SA, "https://example.invalid/license",
                LocalDateTime.now().minusDays(40));
        artistRepository.saveAndFlush(artist);
        stubPhoto(artist.getItunesArtistId(), "Q7", "Old.jpg", "누군가", "CC BY-NC-SA 4.0");

        syncService.syncImages();

        Artist reloaded = artistRepository.findByItunesArtistId(artist.getItunesArtistId()).orElseThrow();
        assertThat(reloaded.getImageStatus()).isEqualTo(ArtistImageStatus.NONE);
        assertThat(reloaded.getImageFile()).isNull();
        assertThat(reloaded.getImageAuthor()).isNull();
        assertThat(reloaded.getImageLicense()).isNull();
        assertThat(reloaded.getImageLicenseUrl()).isNull();
    }

    @Test
    void 이미_등록된_아티스트는_다시_등록하지_않는다() {
        long artistId = newId();
        saveSong(artistId, "중복 " + artistId);

        assertThat(artistRegistrar.registerNewArtists(100)).isEqualTo(1);
        assertThat(artistRegistrar.registerNewArtists(100)).isZero();
    }

    @Test
    void 위키데이터에_MBID가_하나면_저장하고_MusicBrainz는_부르지_않는다() {
        long artistId = newId();
        saveSong(artistId, "MBID " + artistId);
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.of("Q" + artistId));
        when(wikimediaClient.findEntity("Q" + artistId)).thenReturn(Optional.of(entity("Q" + artistId, null,
                List.of(MBID_A))));

        SyncResult result = syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(result.withMusicbrainzId()).isEqualTo(1);
        assertThat(artist.getMusicbrainzId()).isEqualTo(MBID_A);
        assertThat(artist.getMbidSource()).isEqualTo(MbidSource.WIKIDATA);
        assertThat(artist.getMbidCheckedAt()).isNotNull();
        verify(musicBrainzClient, never()).findArtistIdsByAppleMusicUrl(anyString(), anyLong());
    }

    @Test
    void 위키데이터에_연결되지_않으면_MusicBrainz의_Apple_Music_링크로_MBID를_찾는다() {
        long artistId = newId();
        saveSong(artistId, "링크 " + artistId);
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.empty());
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("us", artistId)).thenReturn(List.of());
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("kr", artistId)).thenReturn(List.of(MBID_B));

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getMusicbrainzId()).isEqualTo(MBID_B);
        assertThat(artist.getMbidSource()).isEqualTo(MbidSource.MUSICBRAINZ_URL);
        assertThat(artist.getImageStatus()).isEqualTo(ArtistImageStatus.NONE);
    }

    @Test
    void 위키데이터_MBID가_여럿이거나_링크가_여러_아티스트를_가리키면_쓰지_않는다() {
        long artistId = newId();
        saveSong(artistId, "모호 " + artistId);
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.of("Q" + artistId));
        when(wikimediaClient.findEntity("Q" + artistId)).thenReturn(Optional.of(entity("Q" + artistId, null,
                List.of(MBID_A, MBID_B))));
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("us", artistId)).thenReturn(List.of(MBID_A, MBID_B));

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getMusicbrainzId()).isNull();
        assertThat(artist.getMbidSource()).isNull();
        assertThat(artist.getMbidCheckedAt()).isNotNull();
        verify(musicBrainzClient, never()).findArtistIdsByAppleMusicUrl("kr", artistId);
    }

    @Test
    void 새_주소에_링크가_없으면_예전_iTunes_주소_링크로_MBID를_찾는다() {
        long artistId = newId();
        saveSong(artistId, "예전 주소 " + artistId);
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.empty());
        when(musicBrainzClient.findArtistIdsByLegacyItunesUrl("us", artistId)).thenReturn(List.of(MBID_B));

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getMusicbrainzId()).isEqualTo(MBID_B);
        assertThat(artist.getMbidSource()).isEqualTo(MbidSource.MUSICBRAINZ_URL);
        verify(musicBrainzClient, never()).searchArtists(anyString());
    }

    @Test
    void 링크가_없으면_이름이_같고_음반_제목이_겹치는_후보_하나만_MBID로_쓰고_비슷한_아티스트를_다시_받게_한다() {
        long artistId = newId();
        String name = "이름 검색 " + artistId;
        saveSong(artistId, name, "Where We Were Together - EP");
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.empty());
        when(musicBrainzClient.searchArtists(name)).thenReturn(List.of(
                new ArtistCandidate(MBID_A, name, 100, List.of()),
                new ArtistCandidate(MBID_B, name, 98, List.of()),
                new ArtistCandidate("other", "다른 " + name, 95, List.of())));
        when(musicBrainzClient.findReleaseGroupTitles(MBID_A)).thenReturn(List.of("Where We Were Together"));
        when(musicBrainzClient.findReleaseGroupTitles(MBID_B)).thenReturn(List.of("Another Album"));

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getMusicbrainzId()).isEqualTo(MBID_A);
        assertThat(artist.getMbidSource()).isEqualTo(MbidSource.MUSICBRAINZ_NAME);
        assertThat(artist.getSimilarStatus()).isEqualTo(ArtistImageStatus.PENDING);
        verify(musicBrainzClient, never()).findReleaseGroupTitles("other");
    }

    @Test
    void 이름_검색_후보가_음반이_겹치지_않거나_다른_Apple_Music_아티스트에_이어져_있으면_쓰지_않는다() {
        long unmatched = newId();
        saveSong(unmatched, "겹침 없음 " + unmatched, "우리 앨범");
        long linkedElsewhere = newId();
        saveSong(linkedElsewhere, "다른 링크 " + linkedElsewhere, "같은 앨범");
        when(wikimediaClient.findItemByAppleMusicArtistId(anyLong())).thenReturn(Optional.empty());
        when(musicBrainzClient.searchArtists("겹침 없음 " + unmatched)).thenReturn(List.of(
                new ArtistCandidate(MBID_A, "겹침 없음 " + unmatched, 100, List.of())));
        when(musicBrainzClient.findReleaseGroupTitles(MBID_A)).thenReturn(List.of("남의 앨범"));
        when(musicBrainzClient.searchArtists("다른 링크 " + linkedElsewhere)).thenReturn(List.of(
                new ArtistCandidate(MBID_B, "다른 링크 " + linkedElsewhere, 100, List.of())));
        when(musicBrainzClient.findReleaseGroupTitles(MBID_B)).thenReturn(List.of("같은 앨범"));
        when(musicBrainzClient.findAppleMusicArtistIds(MBID_B)).thenReturn(List.of(linkedElsewhere + 1));

        syncService.syncImages();

        assertThat(artistRepository.findByItunesArtistId(unmatched).orElseThrow().getMusicbrainzId()).isNull();
        Artist other = artistRepository.findByItunesArtistId(linkedElsewhere).orElseThrow();
        assertThat(other.getMusicbrainzId()).isNull();
        assertThat(other.getMbidCheckedAt()).isNotNull();
    }

    @Test
    void MusicBrainz가_실패하면_기존_MBID를_두고_사진은_계속_수집하며_나머지는_부르지_않는다() {
        Artist first = savedArtist(ArtistImageStatus.PENDING, null);
        first.recordMusicbrainzId(MBID_B, MbidSource.MUSICBRAINZ_URL, LocalDateTime.now().minusDays(40));
        artistRepository.saveAndFlush(first);
        Artist second = savedArtist(ArtistImageStatus.PENDING, null);
        jdbcTemplate.update("update artists set mbid_checked_at = null where id = ?", second.getId());
        stubPhoto(first.getItunesArtistId(), "Q" + first.getItunesArtistId(), "First.jpg", "작가", CC_BY_SA);
        stubPhoto(second.getItunesArtistId(), "Q" + second.getItunesArtistId(), "Second.jpg", "작가", CC_BY_SA);
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl(anyString(), anyLong())).thenThrow(
                HttpServerErrorException.create(HttpStatus.SERVICE_UNAVAILABLE, "Unavailable", new HttpHeaders(),
                        new byte[0], null));

        SyncResult result = syncService.syncImages();

        assertThat(result.found()).isEqualTo(2);
        Artist reloaded = artistRepository.findById(first.getId()).orElseThrow();
        assertThat(reloaded.getMusicbrainzId()).isEqualTo(MBID_B);
        assertThat(reloaded.getMbidSource()).isEqualTo(MbidSource.MUSICBRAINZ_URL);
        assertThat(artistRepository.findById(second.getId()).orElseThrow().getMbidCheckedAt()).isNull();
        verify(musicBrainzClient, times(1)).findArtistIdsByAppleMusicUrl(anyString(), anyLong());
    }

    @Test
    void MusicBrainz를_설정하지_않으면_위키데이터에서_온_MBID만_위키데이터_결과로_지운다() {
        when(musicBrainzClient.configured()).thenReturn(false);
        Artist fromWikidata = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(40));
        fromWikidata.recordMusicbrainzId(MBID_A, MbidSource.WIKIDATA, LocalDateTime.now().minusDays(40));
        artistRepository.saveAndFlush(fromWikidata);
        Artist fromLink = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(40));
        fromLink.recordMusicbrainzId(MBID_B, MbidSource.MUSICBRAINZ_URL, LocalDateTime.now().minusDays(40));
        artistRepository.saveAndFlush(fromLink);
        when(wikimediaClient.findItemByAppleMusicArtistId(anyLong())).thenReturn(Optional.empty());

        syncService.syncImages();

        Artist clearedArtist = artistRepository.findById(fromWikidata.getId()).orElseThrow();
        Artist keptArtist = artistRepository.findById(fromLink.getId()).orElseThrow();
        assertThat(clearedArtist.getMusicbrainzId()).isNull();
        assertThat(clearedArtist.getMbidCheckedAt()).isAfter(LocalDateTime.now().minusDays(1));
        assertThat(keptArtist.getMusicbrainzId()).isEqualTo(MBID_B);
        verify(musicBrainzClient, never()).findArtistIdsByAppleMusicUrl(anyString(), anyLong());
    }

    @Test
    void 수동으로_지정한_MBID는_외부_조회_없이_그대로_둔다() {
        Artist artist = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(40));
        jdbcTemplate.update("update artists set musicbrainz_id = ?, mbid_source = 'MANUAL' where id = ?",
                MBID_A, artist.getId());
        when(wikimediaClient.findItemByAppleMusicArtistId(artist.getItunesArtistId())).thenReturn(Optional.empty());

        syncService.syncImages();

        Artist reloaded = artistRepository.findById(artist.getId()).orElseThrow();
        assertThat(reloaded.getMusicbrainzId()).isEqualTo(MBID_A);
        assertThat(reloaded.getMbidSource()).isEqualTo(MbidSource.MANUAL);
        verify(musicBrainzClient, never()).findArtistIdsByAppleMusicUrl(anyString(), anyLong());
    }

    @Test
    void MBID를_확인한_적_없는_아티스트는_사진_재검사_주기와_관계없이_확인한다() {
        Artist artist = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(1));
        jdbcTemplate.update("update artists set mbid_checked_at = null where id = ?", artist.getId());
        when(wikimediaClient.findItemByAppleMusicArtistId(artist.getItunesArtistId())).thenReturn(Optional.empty());

        syncService.syncImages();

        verify(wikimediaClient).findItemByAppleMusicArtistId(artist.getItunesArtistId());
        assertThat(artistRepository.findById(artist.getId()).orElseThrow().getMbidCheckedAt()).isNotNull();
    }

    @Test
    void 위키데이터_정보와_멤버_레이블을_저장하고_다시_수집하면_통째로_교체한다() {
        long artistId = newId();
        saveSong(artistId, "정보 그룹");
        String item = "Q" + artistId;
        InfoClaims first = new InfoClaims(ArtistInfoKind.GROUP, LocalDate.of(2015, 1, 1), DatePrecision.YEAR,
                List.of("Q8684"), List.of("Q20", "Q21"), List.of(), List.of("Q30"), "https://example.com",
                "group.official", null, "group_x");
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.of(item));
        when(wikimediaClient.findEntity(item)).thenReturn(Optional.of(new WikidataEntity(item, null, List.of(),
                List.of(), List.of(), List.of(), null, null, first)));
        when(wikimediaClient.findRelatedEntities(List.of("Q8684", "Q20", "Q21", "Q30"))).thenReturn(Map.of(
                "Q8684", new RelatedEntity("Q8684", "서울", null, "Q884"),
                "Q20", new RelatedEntity("Q20", "첫째 멤버", 777L, null),
                "Q21", new RelatedEntity("Q21", "둘째 멤버", null, null),
                "Q30", new RelatedEntity("Q30", "레이블", null, null)));
        when(wikimediaClient.findRelatedEntities(List.of("Q884")))
                .thenReturn(Map.of("Q884", new RelatedEntity("Q884", "대한민국", null, "Q884")));

        assertThat(syncService.syncArtist(artistRegistrarId(artistId))).isTrue();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getInfoStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(artist.getInfoKind()).isEqualTo(ArtistInfoKind.GROUP);
        assertThat(artist.getBeginDate()).isEqualTo(LocalDate.of(2015, 1, 1));
        assertThat(artist.getBeginPrecision()).isEqualTo(DatePrecision.YEAR);
        assertThat(artist.getOriginLabel()).isEqualTo("서울, 대한민국");
        assertThat(artist.getWebsiteUrl()).isEqualTo("https://example.com");
        assertThat(artist.getInstagramHandle()).isEqualTo("group.official");
        assertThat(artist.getXHandle()).isEqualTo("group_x");
        assertThat(relationsOf(artist)).containsExactly(
                "LABEL:1:레이블:null", "MEMBER:1:첫째 멤버:777", "MEMBER:2:둘째 멤버:null");

        // 다음 수집에서 멤버가 바뀌면 이전 행은 남지 않음. 같은 대상을 다시 넣어도 유니크 충돌 없음
        InfoClaims second = new InfoClaims(ArtistInfoKind.GROUP, null, null, List.of(), List.of("Q21"), List.of(),
                List.of(), null, null, null, null);
        when(wikimediaClient.findEntity(item)).thenReturn(Optional.of(new WikidataEntity(item, null, List.of(),
                List.of(), List.of(), List.of(), null, null, second)));
        when(wikimediaClient.findRelatedEntities(List.of("Q21")))
                .thenReturn(Map.of("Q21", new RelatedEntity("Q21", "둘째 멤버", null, null)));

        syncService.syncArtist(artist.getId());

        Artist reloaded = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(reloaded.getOriginLabel()).isNull();
        assertThat(reloaded.getWebsiteUrl()).isNull();
        assertThat(relationsOf(reloaded)).containsExactly("MEMBER:1:둘째 멤버:null");
    }

    @Test
    void 이름_묶음_조회가_실패하면_정보만_건너뛰고_사진은_반영한다() {
        long artistId = newId();
        saveSong(artistId, "정보 실패");
        String item = "Q" + artistId;
        InfoClaims claims = new InfoClaims(ArtistInfoKind.PERSON, null, null, List.of("Q8684"), List.of(), List.of(),
                List.of(), null, null, null, null);
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.of(item));
        when(wikimediaClient.findEntity(item)).thenReturn(Optional.of(new WikidataEntity(item, "Face.jpg", List.of(),
                List.of(), List.of(), List.of(), null, null, claims)));
        when(wikimediaClient.findFileLicense("Face.jpg")).thenReturn(Optional.of(new CommonsFile("Face.jpg", "작가",
                CC_BY_SA, "https://creativecommons.org/licenses/by-sa/4.0", 800, 1000, "image/jpeg")));
        when(wikimediaClient.findRelatedEntities(List.of("Q8684"))).thenThrow(new IllegalStateException("장애"));

        assertThat(syncService.syncArtist(artistRegistrarId(artistId))).isTrue();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getImageStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(artist.getInfoStatus()).isEqualTo(ArtistImageStatus.PENDING);
    }

    @Test
    void 위키데이터_항목이_없으면_정보는_NONE이다() {
        long artistId = newId();
        saveSong(artistId, "항목 없음");
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.empty());

        assertThat(syncService.syncArtist(artistRegistrarId(artistId))).isTrue();

        assertThat(artistRepository.findByItunesArtistId(artistId).orElseThrow().getInfoStatus())
                .isEqualTo(ArtistImageStatus.NONE);
    }

    @Test
    void 별칭은_iTunes_이름과_위키데이터_이름_별칭을_정규화해_중복_없이_저장한다() {
        long artistId = newId();
        saveSong(artistId, "Silica Gel");
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.of("Q" + artistId));
        when(wikimediaClient.findEntity("Q" + artistId)).thenReturn(Optional.of(new WikidataEntity(
                "Q" + artistId, null, List.of(), List.of("실리카겔", "Silica Gel"), List.of("SILICA GEL", "실리카 겔"),
                List.of(), null, null)));

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(aliasesOf(artist)).containsExactlyInAnyOrder(
                "Silica Gel:silicagel:ITUNES",
                "실리카겔:실리카겔:WIKIDATA_LABEL");
    }

    @Test
    void 대표_이름이_활동명과_다른_본명이면_대표_이름을_별칭_등급으로_낮춘다() {
        long stageNamed = newId();
        saveSong(stageNamed, "진영");
        when(wikimediaClient.findItemByAppleMusicArtistId(stageNamed)).thenReturn(Optional.of("Q" + stageNamed));
        when(wikimediaClient.findEntity("Q" + stageNamed)).thenReturn(Optional.of(new WikidataEntity(
                "Q" + stageNamed, null, List.of(), List.of("박진영", "Park Jin-young"), List.of("Junior"),
                List.of("박진영"), null, null)));
        long realNamed = newId();
        saveSong(realNamed, "최예나");
        when(wikimediaClient.findItemByAppleMusicArtistId(realNamed)).thenReturn(Optional.of("Q" + realNamed));
        when(wikimediaClient.findEntity("Q" + realNamed)).thenReturn(Optional.of(new WikidataEntity(
                "Q" + realNamed, null, List.of(), List.of("최예나", "Choi Ye-na"), List.of(), List.of("최예나"), null, null)));

        syncService.syncImages();

        assertThat(aliasesOf(artistRepository.findByItunesArtistId(stageNamed).orElseThrow()))
                .containsExactlyInAnyOrder("진영:진영:ITUNES", "박진영:박진영:WIKIDATA_ALIAS",
                        "Park Jin-young:parkjinyoung:WIKIDATA_ALIAS", "Junior:junior:WIKIDATA_ALIAS");
        assertThat(aliasesOf(artistRepository.findByItunesArtistId(realNamed).orElseThrow()))
                .containsExactlyInAnyOrder("최예나:최예나:ITUNES", "Choi Ye-na:choiyena:WIKIDATA_LABEL");
    }

    @Test
    void 재검사에서_사라진_별칭은_지우고_수동_별칭은_남긴다() {
        Artist artist = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(40));
        artistAliasRepository.saveAndFlush(new ArtistAlias(artist, "옛 별칭", "옛별칭", ArtistAliasSource.WIKIDATA_ALIAS));
        artistAliasRepository.saveAndFlush(new ArtistAlias(artist, "수동 별칭", "수동별칭", ArtistAliasSource.MANUAL));
        when(wikimediaClient.findItemByAppleMusicArtistId(artist.getItunesArtistId())).thenReturn(Optional.empty());

        syncService.syncImages();

        assertThat(aliasesOf(artist)).containsExactlyInAnyOrder(
                artist.getName() + ":" + ArtistNames.normalize(artist.getName()) + ":ITUNES",
                "수동 별칭:수동별칭:MANUAL");
    }

    @Test
    void 공용_분류에서_이름이_든_가로_사진을_배경으로_고르고_사진_크기와_출처를_남긴다() {
        long artistId = newId();
        saveSong(artistId, "배경 가수 " + artistId);
        String item = "Q" + artistId;
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.of(item));
        // 파일 이름은 위키데이터 영어 이름과 맞춰 봄
        when(wikimediaClient.findEntity(item)).thenReturn(Optional.of(new WikidataEntity(item, "Portrait.jpg",
                List.of(), List.of("Banner Singer"), List.of(), List.of(), "Banner singer", null)));
        when(wikimediaClient.findFileLicense("Portrait.jpg")).thenReturn(Optional.of(new CommonsFile(
                "Portrait.jpg", "김사진", CC_BY_SA, "https://creativecommons.org/licenses/by-sa/4.0", 800, 1000,
                "image/jpeg")));
        when(wikimediaClient.findCategoryImages("Banner singer")).thenReturn(List.of(
                new CommonsFile("Portrait.jpg", "김사진", CC_BY_SA, "", 800, 1000, "image/jpeg"),
                new CommonsFile("Logo.png", "김사진", CC_BY_SA, "", 2000, 1000, "image/png"),
                new CommonsFile("Stage lights at festival.jpg", "이무대", "CC BY 2.0", "", 2400, 1200, "image/jpeg"),
                new CommonsFile("Banner Singer live at festival.jpg", "이무대", "CC BY 2.0",
                        "https://creativecommons.org/licenses/by/2.0", 2400, 1200, "image/jpeg")));

        SyncResult result = syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(result.banners()).isEqualTo(1);
        assertThat(artist.getImageSource()).isEqualTo(ArtistMediaSource.WIKIMEDIA);
        assertThat(artist.getImageWidth()).isEqualTo(800);
        assertThat(artist.getImageHeight()).isEqualTo(1000);
        assertThat(artist.getBannerStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(artist.getBannerSource()).isEqualTo(ArtistMediaSource.WIKIMEDIA);
        assertThat(artist.getBannerFile()).isEqualTo("Banner Singer live at festival.jpg");
        assertThat(artist.getBannerAuthor()).isEqualTo("이무대");
        assertThat(artist.getBannerLicense()).isEqualTo("CC BY 2.0");
        assertThat(artist.getBannerFocusY()).isEqualTo(Artist.DEFAULT_BANNER_FOCUS_Y);
        verify(fanartClient, never()).findArtistImages(anyString());
    }

    @Test
    void 분류도_페이지_배너도_없으면_분류를_묻지_않고_배경_없음으로_둔다() {
        long artistId = newId();
        saveSong(artistId, "배경 없음 " + artistId);
        stubPhoto(artistId, "Q" + artistId, "Only.jpg", "김사진", CC_BY_SA);

        syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(artist.getBannerStatus()).isEqualTo(ArtistImageStatus.NONE);
        assertThat(artist.getBannerFile()).isNull();
        verify(wikimediaClient, never()).findCategoryImages(anyString());
    }

    @Test
    void Fanart_tv_키가_있으면_이번에_찾은_MBID로_사진과_배경을_저장한다() {
        when(fanartClient.configured()).thenReturn(true);
        long artistId = newId();
        saveSong(artistId, "팬아트 " + artistId);
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.of("Q" + artistId));
        when(wikimediaClient.findEntity("Q" + artistId)).thenReturn(Optional.of(entity("Q" + artistId, null,
                List.of(MBID_A))));
        when(fanartClient.findArtistImages(MBID_A)).thenReturn(new ArtistImages(THUMB, BACKGROUND));

        SyncResult result = syncService.syncImages();

        Artist artist = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(result.fanart()).isEqualTo(1);
        assertThat(artist.getFanartStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(artist.getFanartThumbUrl()).isEqualTo(THUMB);
        assertThat(artist.getFanartBackgroundUrl()).isEqualTo(BACKGROUND);
        assertThat(artist.getFanartCheckedAt()).isNotNull();
        assertThat(artist.getImageStatus()).isEqualTo(ArtistImageStatus.NONE);
    }

    @Test
    void Fanart_tv가_실패하면_이번_실행에서만_끄고_위키미디어_수집은_계속한다() {
        when(fanartClient.configured()).thenReturn(true);
        Artist first = savedArtist(ArtistImageStatus.PENDING, null);
        first.recordMusicbrainzId(MBID_A, MbidSource.MUSICBRAINZ_URL, LocalDateTime.now());
        artistRepository.saveAndFlush(first);
        Artist second = savedArtist(ArtistImageStatus.PENDING, null);
        second.recordMusicbrainzId(MBID_B, MbidSource.MUSICBRAINZ_URL, LocalDateTime.now());
        artistRepository.saveAndFlush(second);
        stubPhoto(first.getItunesArtistId(), "Q" + first.getItunesArtistId(), "First.jpg", "작가", CC_BY_SA);
        stubPhoto(second.getItunesArtistId(), "Q" + second.getItunesArtistId(), "Second.jpg", "작가", CC_BY_SA);
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("us", first.getItunesArtistId())).thenReturn(List.of(MBID_A));
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("us", second.getItunesArtistId()))
                .thenReturn(List.of(MBID_B));
        when(fanartClient.findArtistImages(anyString())).thenThrow(HttpServerErrorException.create(
                HttpStatus.SERVICE_UNAVAILABLE, "Unavailable", new HttpHeaders(), new byte[0], null));

        SyncResult result = syncService.syncImages();

        assertThat(result.found()).isEqualTo(2);
        assertThat(result.interrupted()).isFalse();
        verify(fanartClient, times(1)).findArtistImages(anyString());
        assertThat(artistRepository.findById(first.getId()).orElseThrow().getFanartStatus())
                .isEqualTo(ArtistImageStatus.PENDING);
        assertThat(artistRepository.findById(second.getId()).orElseThrow().getImageStatus())
                .isEqualTo(ArtistImageStatus.FOUND);
    }

    @Test
    void MBID가_바뀌면_이전_Fanart_tv_결과를_지우고_새_MBID로_다시_본다() {
        when(fanartClient.configured()).thenReturn(true);
        Artist artist = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(40));
        artist.recordMusicbrainzId(MBID_A, MbidSource.WIKIDATA, LocalDateTime.now().minusDays(40));
        artist.applyFanart(THUMB, BACKGROUND, LocalDateTime.now().minusDays(1));
        artistRepository.saveAndFlush(artist);
        long itunesId = artist.getItunesArtistId();
        when(wikimediaClient.findItemByAppleMusicArtistId(itunesId)).thenReturn(Optional.of("Q" + itunesId));
        when(wikimediaClient.findEntity("Q" + itunesId)).thenReturn(Optional.of(entity("Q" + itunesId, null,
                List.of(MBID_B))));
        when(fanartClient.findArtistImages(MBID_B)).thenReturn(ArtistImages.none());

        syncService.syncImages();

        Artist reloaded = artistRepository.findById(artist.getId()).orElseThrow();
        assertThat(reloaded.getMusicbrainzId()).isEqualTo(MBID_B);
        assertThat(reloaded.getFanartStatus()).isEqualTo(ArtistImageStatus.NONE);
        assertThat(reloaded.getFanartThumbUrl()).isNull();
        assertThat(reloaded.getFanartBackgroundUrl()).isNull();
        verify(fanartClient, never()).findArtistImages(MBID_A);
    }

    @Test
    void 위키미디어_확인이_끝나도_Fanart_tv를_확인하지_않은_MBID_아티스트는_대상이다() {
        when(fanartClient.configured()).thenReturn(true);
        Artist artist = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(1));
        artist.recordMusicbrainzId(MBID_A, MbidSource.MUSICBRAINZ_URL, LocalDateTime.now());
        artistRepository.saveAndFlush(artist);
        // Fanart.tv 차례로 뽑혀도 같은 조회 순서를 거치므로 MBID 확인 경로도 그대로 돌려 줌
        when(wikimediaClient.findItemByAppleMusicArtistId(artist.getItunesArtistId())).thenReturn(Optional.empty());
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("us", artist.getItunesArtistId()))
                .thenReturn(List.of(MBID_A));
        when(fanartClient.findArtistImages(MBID_A)).thenReturn(new ArtistImages(THUMB, null));

        syncService.syncImages();

        Artist reloaded = artistRepository.findById(artist.getId()).orElseThrow();
        assertThat(reloaded.getFanartStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(reloaded.getFanartThumbUrl()).isEqualTo(THUMB);
        assertThat(reloaded.getMusicbrainzId()).isEqualTo(MBID_A);
    }

    @Test
    void 키가_없으면_Fanart_tv만_남은_아티스트는_대상이_아니고_한_명_즉시_수집도_같은_순서로_반영한다() {
        Artist waiting = savedArtist(ArtistImageStatus.FOUND, LocalDateTime.now().minusDays(1));
        waiting.recordMusicbrainzId(MBID_A, MbidSource.MUSICBRAINZ_URL, LocalDateTime.now());
        artistRepository.saveAndFlush(waiting);
        Artist single = savedArtist(ArtistImageStatus.PENDING, null);
        stubPhoto(single.getItunesArtistId(), "Q" + single.getItunesArtistId(), "Single.jpg", "작가", CC_BY_SA);

        assertThat(syncService.needsCollection(waiting)).isFalse();
        assertThat(syncService.needsCollection(single)).isTrue();
        assertThat(syncService.syncArtist(single.getId())).isTrue();

        verify(wikimediaClient, never()).findItemByAppleMusicArtistId(waiting.getItunesArtistId());
        Artist reloaded = artistRepository.findById(single.getId()).orElseThrow();
        assertThat(reloaded.getImageFile()).isEqualTo("Single.jpg");
        assertThat(syncService.needsCollection(reloaded)).isFalse();
    }

    @Test
    void 즉시_수집은_Fanart_tv_사진을_먼저_저장하고_위키미디어_사진은_2차로_미룬다() {
        when(fanartClient.configured()).thenReturn(true);
        Artist artist = savedArtist(ArtistImageStatus.PENDING, null);
        long itunesId = artist.getItunesArtistId();
        when(wikimediaClient.findItemByAppleMusicArtistId(itunesId)).thenReturn(Optional.of("Q" + itunesId));
        when(wikimediaClient.findEntity("Q" + itunesId)).thenReturn(Optional.of(entity("Q" + itunesId, "Profile.jpg",
                List.of(MBID_A))));
        when(fanartClient.findArtistImages(MBID_A)).thenReturn(new ArtistImages(THUMB, BACKGROUND));
        // 2차 조회가 시작된 순간의 저장 상태
        AtomicReference<Artist> duringSecond = new AtomicReference<>();
        when(wikimediaClient.findFileLicense("Profile.jpg")).thenAnswer(invocation -> {
            duringSecond.set(artistRepository.findById(artist.getId()).orElseThrow());
            return Optional.of(new CommonsFile("Profile.jpg", "작가", CC_BY_SA,
                    "https://creativecommons.org/licenses/by-sa/4.0", 800, 1000, "image/jpeg"));
        });

        assertThat(syncService.syncArtist(artist.getId())).isTrue();

        Artist first = duringSecond.get();
        assertThat(first.getFanartStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(first.getFanartThumbUrl()).isEqualTo(THUMB);
        assertThat(first.getFanartBackgroundUrl()).isEqualTo(BACKGROUND);
        assertThat(first.getMusicbrainzId()).isEqualTo(MBID_A);
        assertThat(first.getImageStatus()).isEqualTo(ArtistImageStatus.PENDING);
        assertThat(first.getInfoStatus()).isEqualTo(ArtistImageStatus.PENDING);
        Artist done = artistRepository.findById(artist.getId()).orElseThrow();
        assertThat(done.getImageFile()).isEqualTo("Profile.jpg");
        assertThat(done.getInfoStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(done.getFanartThumbUrl()).isEqualTo(THUMB);
        InOrder order = inOrder(fanartClient, wikimediaClient);
        order.verify(fanartClient).findArtistImages(MBID_A);
        order.verify(wikimediaClient).findFileLicense("Profile.jpg");
    }

    @Test
    void Fanart_tv_사진이_없으면_위키미디어_사진을_1차로_저장하고_배경은_2차에_채운다() {
        when(fanartClient.configured()).thenReturn(true);
        Artist artist = savedArtist(ArtistImageStatus.PENDING, null);
        long itunesId = artist.getItunesArtistId();
        when(wikimediaClient.findItemByAppleMusicArtistId(itunesId)).thenReturn(Optional.of("Q" + itunesId));
        when(wikimediaClient.findEntity("Q" + itunesId)).thenReturn(Optional.of(new WikidataEntity("Q" + itunesId,
                "Profile.jpg", List.of(MBID_A), List.of(), List.of(), List.of(), "Category " + itunesId, null)));
        when(fanartClient.findArtistImages(MBID_A)).thenReturn(ArtistImages.none());
        when(wikimediaClient.findFileLicense("Profile.jpg")).thenReturn(Optional.of(new CommonsFile("Profile.jpg",
                "작가", CC_BY_SA, "https://creativecommons.org/licenses/by-sa/4.0", 800, 1000, "image/jpeg")));
        AtomicReference<Artist> duringSecond = new AtomicReference<>();
        when(wikimediaClient.findCategoryImages("Category " + itunesId)).thenAnswer(invocation -> {
            duringSecond.set(artistRepository.findById(artist.getId()).orElseThrow());
            return List.of();
        });

        assertThat(syncService.syncArtist(artist.getId())).isTrue();

        Artist first = duringSecond.get();
        assertThat(first.getImageStatus()).isEqualTo(ArtistImageStatus.FOUND);
        assertThat(first.getImageFile()).isEqualTo("Profile.jpg");
        assertThat(first.getFanartStatus()).isEqualTo(ArtistImageStatus.NONE);
        assertThat(first.getBannerStatus()).isEqualTo(ArtistImageStatus.PENDING);
        assertThat(artistRepository.findById(artist.getId()).orElseThrow().getBannerStatus())
                .isEqualTo(ArtistImageStatus.NONE);
        // 위키미디어 프로필 사진은 1차에서 한 번만 확인
        verify(wikimediaClient, times(1)).findFileLicense("Profile.jpg");
    }

    @Test
    void 위키데이터에_MBID가_없으면_MusicBrainz로_찾은_MBID의_Fanart_tv_사진까지_1차에_정한다() {
        when(fanartClient.configured()).thenReturn(true);
        Artist artist = savedArtist(ArtistImageStatus.PENDING, null);
        long itunesId = artist.getItunesArtistId();
        when(wikimediaClient.findItemByAppleMusicArtistId(itunesId)).thenReturn(Optional.of("Q" + itunesId));
        when(wikimediaClient.findEntity("Q" + itunesId)).thenReturn(Optional.of(entity("Q" + itunesId, "Profile.jpg",
                List.of())));
        when(musicBrainzClient.findArtistIdsByAppleMusicUrl("us", itunesId)).thenReturn(List.of(MBID_A));
        when(fanartClient.findArtistImages(MBID_A)).thenReturn(new ArtistImages(THUMB, null));
        AtomicReference<Artist> duringSecond = new AtomicReference<>();
        when(wikimediaClient.findFileLicense("Profile.jpg")).thenAnswer(invocation -> {
            duringSecond.set(artistRepository.findById(artist.getId()).orElseThrow());
            return Optional.empty();
        });

        assertThat(syncService.syncArtist(artist.getId())).isTrue();

        Artist first = duringSecond.get();
        assertThat(first.getMusicbrainzId()).isEqualTo(MBID_A);
        assertThat(first.getMbidSource()).isEqualTo(MbidSource.MUSICBRAINZ_URL);
        assertThat(first.getFanartThumbUrl()).isEqualTo(THUMB);
        assertThat(first.getImageStatus()).isEqualTo(ArtistImageStatus.PENDING);
        assertThat(artistRepository.findById(artist.getId()).orElseThrow().getImageStatus())
                .isEqualTo(ArtistImageStatus.NONE);
    }

    @Test
    void 즉시_수집의_2차_조회가_실패해도_1차_저장분은_남는다() {
        when(fanartClient.configured()).thenReturn(true);
        Artist artist = savedArtist(ArtistImageStatus.PENDING, null);
        long itunesId = artist.getItunesArtistId();
        when(wikimediaClient.findItemByAppleMusicArtistId(itunesId)).thenReturn(Optional.of("Q" + itunesId));
        when(wikimediaClient.findEntity("Q" + itunesId)).thenReturn(Optional.of(entity("Q" + itunesId, "Profile.jpg",
                List.of(MBID_A))));
        when(fanartClient.findArtistImages(MBID_A)).thenReturn(new ArtistImages(THUMB, BACKGROUND));
        when(wikimediaClient.findFileLicense("Profile.jpg")).thenThrow(HttpClientErrorException.create(
                HttpStatus.TOO_MANY_REQUESTS, "Too Many Requests", new HttpHeaders(), new byte[0], null));

        assertThat(syncService.syncArtist(artist.getId())).isFalse();

        Artist reloaded = artistRepository.findById(artist.getId()).orElseThrow();
        assertThat(reloaded.getFanartThumbUrl()).isEqualTo(THUMB);
        assertThat(reloaded.getImageStatus()).isEqualTo(ArtistImageStatus.PENDING);
    }

    // 곡만 저장된 아티스트를 등록하고 내부 번호를 돌려줌
    private Long artistRegistrarId(long itunesArtistId) {
        artistRegistrar.registerNewArtists(100);
        return artistRepository.findByItunesArtistId(itunesArtistId).orElseThrow().getId();
    }

    private List<String> relationsOf(Artist artist) {
        return artistRelationRepository.findByArtistIdOrdered(artist.getId()).stream()
                .map(relation -> relation.getRelation() + ":" + relation.getPosition() + ":" + relation.getName() + ":"
                        + relation.getItunesArtistId())
                .toList();
    }

    private List<String> aliasesOf(Artist artist) {
        return artistAliasRepository.findByArtistId(artist.getId()).stream()
                .map(alias -> alias.getAlias() + ":" + alias.getNormalized() + ":" + alias.getSource())
                .toList();
    }

    private WikidataEntity entity(String id, String imageFile, List<String> musicbrainzIds) {
        return new WikidataEntity(id, imageFile, musicbrainzIds, List.of(), List.of(), List.of(), null, null);
    }

    private CommonsFile photo(String file, int width, int height) {
        return new CommonsFile(file, "김사진", CC_BY_SA, "https://creativecommons.org/licenses/by-sa/4.0", width, height,
                "image/jpeg");
    }

    private void stubPhoto(long artistId, String wikidataId, String file, String author, String license) {
        when(wikimediaClient.findItemByAppleMusicArtistId(artistId)).thenReturn(Optional.of(wikidataId));
        when(wikimediaClient.findEntity(wikidataId)).thenReturn(Optional.of(entity(wikidataId, file, List.of())));
        when(wikimediaClient.findFileLicense(file)).thenReturn(Optional.of(new CommonsFile(
                file, author, license, "https://creativecommons.org/licenses/by-sa/4.0", 800, 1000, "image/jpeg")));
    }

    // MBID 확인 시각을 채워 사진 재검사 주기만으로 대상 여부가 정해지게 함
    private Artist savedArtist(ArtistImageStatus status, LocalDateTime checkedAt) {
        long artistId = newId();
        Artist artist = new Artist(artistId, "기존 " + artistId);
        artist.setImageStatus(status);
        artist.setImageCheckedAt(checkedAt);
        // 배경은 사진과 같은 조회에서 정해지므로 사진 재검사 주기만 보도록 확인한 것으로 둠
        artist.setBannerStatus(status == ArtistImageStatus.PENDING ? ArtistImageStatus.PENDING : ArtistImageStatus.NONE);
        artist.setBannerCheckedAt(checkedAt);
        // 위키데이터 정보도 사진과 같은 조회에서 정해지므로 같은 상태로 둠
        if (status != ArtistImageStatus.PENDING) {
            artist.applyNoInfo(checkedAt);
        }
        artist.recordMusicbrainzId(null, null, LocalDateTime.now());
        return artistRepository.saveAndFlush(artist);
    }

    private void saveSong(long artistId, String artistName) {
        saveSong(artistId, artistName, null);
    }

    private void saveSong(long artistId, String artistName, String album) {
        Song song = new Song();
        song.setItunesTrackId(IDS.incrementAndGet());
        song.setTitle("곡");
        song.setArtist(artistName);
        song.setAlbum(album);
        song.setGenre("K-Pop");
        song.setItunesArtistId(artistId);
        songRepository.saveAndFlush(song);
    }

    private long newId() {
        return IDS.incrementAndGet();
    }
}
