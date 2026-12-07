package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.ArtistInfoKind;
import io.github.haengguk.wavespace.models.ArtistRelation;
import io.github.haengguk.wavespace.models.ArtistRelationType;
import io.github.haengguk.wavespace.models.DatePrecision;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRelationRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.services.ItunesClient;
import io.github.haengguk.wavespace.services.catalog.ArtistImageOnDemandService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.client.ResourceAccessException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// Fanart.tv 우선순위를 보려고 키를 켠 컨텍스트. 키를 비운 경우는 ArtistMediaResolverTests가 확인
@PostgreSqlIntegrationTest
@TestPropertySource(properties = "app.fanart.api-key=test-fanart-key")
class ArtistProfileApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 700);
    private static final String THUMB = "https://assets.fanart.tv/fanart/music/m/artistthumb/a.jpg";
    private static final String BACKGROUND = "https://assets.fanart.tv/fanart/music/m/artistbackground/b.jpg";

    @MockitoBean
    private ItunesClient itunesClient;
    @MockitoBean
    private ArtistImageOnDemandService onDemandImages;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ArtistRelationRepository artistRelationRepository;
    @Autowired
    private AlbumRepository albumRepository;

    @BeforeEach
    void setUp() {
        reset(itunesClient, onDemandImages);
        when(itunesClient.searchAlbums(anyString())).thenReturn(List.of());
    }

    @Test
    void 비로그인도_이름으로_찾은_아티스트의_사진과_크레딧을_받는다() throws Exception {
        String name = "사진 가수 " + SEQUENCE.incrementAndGet();
        long artistId = SEQUENCE.incrementAndGet();
        saveSong(name, artistId);
        saveArtist(artistId, name, ArtistImageStatus.FOUND);

        mockMvc.perform(get("/api/artists/{name}/profile", name))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itunesArtistId").value(artistId))
                .andExpect(jsonPath("$.name").value(name))
                .andExpect(jsonPath("$.imageStatus").value("FOUND"))
                .andExpect(jsonPath("$.image.source").value("WIKIMEDIA"))
                .andExpect(jsonPath("$.image.url").doesNotExist())
                .andExpect(jsonPath("$.image.fileName").value("Artist photo.jpg"))
                .andExpect(jsonPath("$.image.author").value("김사진"))
                .andExpect(jsonPath("$.image.license").value("CC BY-SA 4.0"))
                .andExpect(jsonPath("$.image.licenseUrl").value("https://creativecommons.org/licenses/by-sa/4.0"));
    }

    @Test
    void 같은_이름이_여러_ID에_걸리면_곡이_가장_많은_ID를_고른다() throws Exception {
        String name = "동명 가수 " + SEQUENCE.incrementAndGet();
        long common = SEQUENCE.incrementAndGet();
        long rare = SEQUENCE.incrementAndGet();
        saveSong(name, common);
        saveSong(name, common);
        saveSong(name, rare);

        mockMvc.perform(get("/api/artists/{name}/profile", name))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itunesArtistId").value(common));
    }

    @Test
    void 아티스트_ID를_넘기면_이름_대신_그_ID로_찾는다() throws Exception {
        String name = "ID 가수 " + SEQUENCE.incrementAndGet();
        long artistId = SEQUENCE.incrementAndGet();
        saveArtist(artistId, name, ArtistImageStatus.FOUND);

        mockMvc.perform(get("/api/artists/{name}/profile", "다른 표기").param("artistId", String.valueOf(artistId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itunesArtistId").value(artistId))
                .andExpect(jsonPath("$.name").value(name))
                .andExpect(jsonPath("$.image.fileName").value("Artist photo.jpg"));
    }

    @Test
    void 사진이_없는_아티스트는_image가_null이다() throws Exception {
        String name = "사진 없는 가수 " + SEQUENCE.incrementAndGet();
        long artistId = SEQUENCE.incrementAndGet();
        saveSong(name, artistId);
        saveArtist(artistId, name, ArtistImageStatus.NONE);

        mockMvc.perform(get("/api/artists/{name}/profile", name))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itunesArtistId").value(artistId))
                .andExpect(jsonPath("$.imageStatus").value("NONE"))
                .andExpect(jsonPath("$.image").doesNotExist())
                .andExpect(jsonPath("$.banner").doesNotExist());
    }

    @Test
    void 아직_확인하지_않은_아티스트와_모르는_아티스트도_200으로_image가_null이다() throws Exception {
        String pending = "대기 가수 " + SEQUENCE.incrementAndGet();
        long pendingId = SEQUENCE.incrementAndGet();
        saveSong(pending, pendingId);
        saveArtist(pendingId, pending, ArtistImageStatus.PENDING);

        mockMvc.perform(get("/api/artists/{name}/profile", pending))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.image").doesNotExist());
        mockMvc.perform(get("/api/artists/{name}/profile", "모르는 가수 " + SEQUENCE.incrementAndGet()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itunesArtistId").doesNotExist())
                .andExpect(jsonPath("$.image").doesNotExist());
    }

    @Test
    void Fanart_tv_사진과_배경이_있으면_위키미디어보다_먼저_내려_준다() throws Exception {
        String name = "팬아트 가수 " + SEQUENCE.incrementAndGet();
        long artistId = SEQUENCE.incrementAndGet();
        Artist artist = saveArtist(artistId, name, ArtistImageStatus.FOUND);
        artist.applyFoundBanner("Stage.jpg", "이무대", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0",
                LocalDateTime.now());
        artist.applyFanart(THUMB, BACKGROUND, LocalDateTime.now());
        artistRepository.save(artist);

        mockMvc.perform(get("/api/artists/{name}/profile", name).param("artistId", String.valueOf(artistId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imageStatus").value("FOUND"))
                .andExpect(jsonPath("$.image.source").value("FANART"))
                .andExpect(jsonPath("$.image.url").value(THUMB))
                .andExpect(jsonPath("$.image.fileName").doesNotExist())
                .andExpect(jsonPath("$.image.author").doesNotExist())
                .andExpect(jsonPath("$.banner.source").value("FANART"))
                .andExpect(jsonPath("$.banner.url").value(BACKGROUND))
                .andExpect(jsonPath("$.banner.focusY").value(30));
    }

    @Test
    void Fanart_tv에_배경이_없으면_위키미디어_배경과_크레딧으로_채운다() throws Exception {
        String name = "혼합 가수 " + SEQUENCE.incrementAndGet();
        long artistId = SEQUENCE.incrementAndGet();
        Artist artist = saveArtist(artistId, name, ArtistImageStatus.FOUND);
        artist.applyFoundBanner("Stage.jpg", "이무대", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0",
                LocalDateTime.now());
        artist.applyFanart(THUMB, null, LocalDateTime.now());
        artistRepository.save(artist);

        mockMvc.perform(get("/api/artists/{name}/profile", name).param("artistId", String.valueOf(artistId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.image.source").value("FANART"))
                .andExpect(jsonPath("$.banner.source").value("WIKIMEDIA"))
                .andExpect(jsonPath("$.banner.url").doesNotExist())
                .andExpect(jsonPath("$.banner.fileName").value("Stage.jpg"))
                .andExpect(jsonPath("$.banner.author").value("이무대"))
                .andExpect(jsonPath("$.banner.license").value("CC BY 2.0"));
    }

    @Test
    void 처음_보는_아티스트는_iTunes로_확인해_등록하고_즉시_수집_중이면_PENDING이다() throws Exception {
        long artistId = SEQUENCE.incrementAndGet();
        String name = "새 가수 " + artistId;
        when(itunesClient.searchAlbums("새 표기")).thenReturn(List.of(itunesAlbum(artistId, name)));
        when(onDemandImages.request(any())).thenReturn(true);

        mockMvc.perform(get("/api/artists/{name}/profile", "새 표기").param("artistId", String.valueOf(artistId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itunesArtistId").value(artistId))
                .andExpect(jsonPath("$.name").value(name))
                .andExpect(jsonPath("$.imageStatus").value("PENDING"))
                .andExpect(jsonPath("$.image").doesNotExist());

        Artist registered = artistRepository.findByItunesArtistId(artistId).orElseThrow();
        assertThat(registered.getImageStatus()).isEqualTo(ArtistImageStatus.PENDING);
        verify(onDemandImages).request(argThat(artist -> artist.getItunesArtistId().equals(artistId)));
    }

    @Test
    void 위키데이터_정보를_읽은_아티스트는_정보와_멤버_레이블을_함께_받고_아직이면_정보가_없다() throws Exception {
        String name = "정보 그룹 " + SEQUENCE.incrementAndGet();
        long artistId = SEQUENCE.incrementAndGet();
        Artist artist = saveArtist(artistId, name, ArtistImageStatus.FOUND);
        artist.applyInfo(ArtistInfoKind.GROUP, LocalDate.of(2015, 1, 1), DatePrecision.YEAR, "서울, 대한민국",
                "https://example.com", "group.official", null, "group_x", LocalDateTime.now());
        artistRepository.save(artist);
        artistRelationRepository.save(new ArtistRelation(artist, ArtistRelationType.MEMBER, (short) 1, "첫째", "Q20", 777L));
        artistRelationRepository.save(new ArtistRelation(artist, ArtistRelationType.MEMBER, (short) 2, "둘째", "Q21", null));
        artistRelationRepository.save(new ArtistRelation(artist, ArtistRelationType.LABEL, (short) 1, "레이블", "Q30", null));

        mockMvc.perform(get("/api/artists/{name}/profile", name).param("artistId", String.valueOf(artistId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.infoStatus").value("FOUND"))
                .andExpect(jsonPath("$.info.wikidataId").value("Q1"))
                .andExpect(jsonPath("$.info.kind").value("GROUP"))
                .andExpect(jsonPath("$.info.beginDate").value("2015-01-01"))
                .andExpect(jsonPath("$.info.beginPrecision").value("YEAR"))
                .andExpect(jsonPath("$.info.origin").value("서울, 대한민국"))
                .andExpect(jsonPath("$.info.x").value("group_x"))
                .andExpect(jsonPath("$.info.members.length()").value(2))
                .andExpect(jsonPath("$.info.members[0].name").value("첫째"))
                .andExpect(jsonPath("$.info.members[0].itunesArtistId").value(777))
                .andExpect(jsonPath("$.info.memberTotal").value(2))
                .andExpect(jsonPath("$.info.labels[0]").value("레이블"));

        String pendingName = "정보 대기 " + SEQUENCE.incrementAndGet();
        long pendingId = SEQUENCE.incrementAndGet();
        saveArtist(pendingId, pendingName, ArtistImageStatus.FOUND);
        mockMvc.perform(get("/api/artists/{name}/profile", pendingName).param("artistId", String.valueOf(pendingId)))
                .andExpect(jsonPath("$.infoStatus").value("NONE"))
                .andExpect(jsonPath("$.info").doesNotExist());
    }

    @Test
    void iTunes_확인에_실패해도_사진_없이_200으로_응답한다() throws Exception {
        when(itunesClient.searchAlbums(anyString())).thenThrow(new ResourceAccessException("timeout"));
        long artistId = SEQUENCE.incrementAndGet();

        mockMvc.perform(get("/api/artists/{name}/profile", "실패 가수").param("artistId", String.valueOf(artistId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itunesArtistId").value(artistId))
                .andExpect(jsonPath("$.imageStatus").value("NONE"))
                .andExpect(jsonPath("$.image").doesNotExist());
        assertThat(artistRepository.findByItunesArtistId(artistId)).isEmpty();
    }

    @Test
    void 곡_상세를_열면_등록된_아티스트의_사진을_낮은_우선순위로_미리_모은다() throws Exception {
        String name = "선행 가수 " + SEQUENCE.incrementAndGet();
        long artistId = SEQUENCE.incrementAndGet();
        Song song = saveSong(name, artistId);
        saveArtist(artistId, name, ArtistImageStatus.PENDING);

        mockMvc.perform(get("/api/songs/{id}", song.getId())).andExpect(status().isOk());
        mockMvc.perform(get("/api/songs/itunes/{trackId}", song.getItunesTrackId())).andExpect(status().isOk());

        verify(onDemandImages, times(2)).prefetch(argThat(artist -> artist.getItunesArtistId() == artistId));
        verify(onDemandImages, never()).request(any());
    }

    @Test
    void 앨범_상세도_등록된_아티스트의_사진을_미리_모은다() throws Exception {
        String name = "앨범 가수 " + SEQUENCE.incrementAndGet();
        long artistId = SEQUENCE.incrementAndGet();
        saveArtist(artistId, name, ArtistImageStatus.PENDING);
        Album album = new Album();
        album.setItunesCollectionId(SEQUENCE.incrementAndGet());
        album.setTitle("앨범");
        album.setArtist(name);
        album.setItunesArtistId(artistId);
        albumRepository.save(album);

        mockMvc.perform(get("/api/albums/{id}", album.getItunesCollectionId())).andExpect(status().isOk());

        verify(onDemandImages).prefetch(argThat(artist -> artist.getItunesArtistId() == artistId));
    }

    @Test
    void 등록되지_않은_아티스트는_곡_상세에서_새로_등록하거나_수집하지_않는다() throws Exception {
        long artistId = SEQUENCE.incrementAndGet();
        Song song = saveSong("미등록 가수 " + artistId, artistId);

        mockMvc.perform(get("/api/songs/{id}", song.getId())).andExpect(status().isOk());

        verify(onDemandImages, never()).prefetch(any());
        assertThat(artistRepository.findByItunesArtistId(artistId)).isEmpty();
    }

    private static ItunesResultDto itunesAlbum(long artistId, String artistName) {
        ItunesResultDto album = new ItunesResultDto();
        album.setArtistId(artistId);
        album.setArtistName(artistName);
        album.setCollectionId(SEQUENCE.incrementAndGet());
        return album;
    }

    private Song saveSong(String artist, long artistId) {
        Song song = new Song();
        song.setItunesTrackId(SEQUENCE.incrementAndGet());
        song.setTitle("곡");
        song.setArtist(artist);
        song.setItunesArtistId(artistId);
        return songRepository.save(song);
    }

    private Artist saveArtist(long artistId, String name, ArtistImageStatus status) {
        Artist artist = new Artist(artistId, name);
        if (status == ArtistImageStatus.FOUND) {
            artist.applyFoundImage("Q1", "Artist photo.jpg", "김사진", "CC BY-SA 4.0",
                    "https://creativecommons.org/licenses/by-sa/4.0", LocalDateTime.now());
        } else {
            artist.setImageStatus(status);
        }
        return artistRepository.save(artist);
    }
}
