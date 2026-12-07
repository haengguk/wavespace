package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.ArtistMediaSource;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistImageSyncService;
import io.github.haengguk.wavespace.services.catalog.MusicBrainzClient;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient.CommonsFile;
import io.github.haengguk.wavespace.services.catalog.WikimediaClient.WikidataEntity;
import io.github.haengguk.wavespace.support.AuthTestClient;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class AdminArtistApiIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 900);
    private static final String CC_BY = "CC BY 4.0";

    @MockitoBean
    private WikimediaClient wikimediaClient;
    @MockitoBean
    private MusicBrainzClient musicBrainzClient;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ArtistImageSyncService syncService;

    private User admin;
    private Artist artist;

    @BeforeEach
    void setUp() {
        reset(wikimediaClient, musicBrainzClient);
        jdbc.update("DELETE FROM admin_audit_logs");
        admin = userRepository.save(new User(AuthTestClient.uniqueUsername("boss"), "encoded"));
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin.getId());
        long itunesId = IDS.incrementAndGet();
        artist = new Artist(itunesId, "지정 가수 " + itunesId);
        artist.applyFoundImage("Q1", "Auto.jpg", "자동", CC_BY, "https://license", LocalDateTime.now());
        artist = artistRepository.saveAndFlush(artist);
    }

    @Test
    void 위키미디어_파일을_프로필_사진으로_지정하면_잠기고_자동_수집이_덮어쓰지_않는다() throws Exception {
        stubFile("Manual photo.jpg", CC_BY, "김지정", 800, 1000, "image/jpeg");

        send(put("/api/admin/artists/{id}/photo", artist.getId()), "{\"fileName\":\"File:Manual_photo.jpg\"}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photo.source").value("MANUAL"))
                .andExpect(jsonPath("$.photo.fileName").value("Manual photo.jpg"))
                .andExpect(jsonPath("$.photo.author").value("김지정"))
                .andExpect(jsonPath("$.shownImage.source").value("MANUAL"))
                .andExpect(jsonPath("$.shownImage.fileName").value("Manual photo.jpg"));

        // 자동 수집이 다른 사진을 찾아도 관리자 지정은 유지
        stubPhotoLookup(artist.getItunesArtistId(), "Other.jpg");
        syncService.syncArtist(artist.getId());

        Artist reloaded = artistRepository.findById(artist.getId()).orElseThrow();
        assertThat(reloaded.getImageSource()).isEqualTo(ArtistMediaSource.MANUAL);
        assertThat(reloaded.getImageFile()).isEqualTo("Manual photo.jpg");
        mockMvc.perform(get("/api/artists/{name}/profile", reloaded.getName())
                        .param("artistId", String.valueOf(reloaded.getItunesArtistId())))
                .andExpect(jsonPath("$.image.source").value("MANUAL"))
                .andExpect(jsonPath("$.image.fileName").value("Manual photo.jpg"));
        Map<String, Object> audit = jdbc.queryForMap("""
                SELECT action, target_type, target_id, details->>'kind' AS kind, details->>'fileName' AS file,
                       details->>'previousFile' AS previous
                FROM admin_audit_logs
                """);
        assertThat(audit).containsEntry("action", "ARTIST_MEDIA_SET").containsEntry("target_type", "ARTIST")
                .containsEntry("kind", "PHOTO").containsEntry("file", "Manual photo.jpg")
                .containsEntry("previous", "Auto.jpg");
        assertThat(((Number) audit.get("target_id")).longValue()).isEqualTo(artist.getId());
    }

    @Test
    void 파일_페이지_주소로_배경을_초점과_함께_지정하고_초점만_고친_뒤_잠금을_풀_수_있다() throws Exception {
        stubFile("Stage wide.jpg", CC_BY, "이무대", 2400, 1200, "image/jpeg");

        send(put("/api/admin/artists/{id}/banner", artist.getId()),
                "{\"fileName\":\"https://commons.wikimedia.org/wiki/File:Stage_wide.jpg\",\"focusY\":40}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.banner.source").value("MANUAL"))
                .andExpect(jsonPath("$.banner.fileName").value("Stage wide.jpg"))
                .andExpect(jsonPath("$.banner.focusY").value(40))
                .andExpect(jsonPath("$.shownBanner.focusY").value(40));

        send(patch("/api/admin/artists/{id}/banner/focus", artist.getId()), "{\"focusY\":65}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.banner.fileName").value("Stage wide.jpg"))
                .andExpect(jsonPath("$.banner.focusY").value(65));

        mockMvc.perform(delete("/api/admin/artists/{id}/banner", artist.getId())
                        .header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.banner.status").value("PENDING"))
                .andExpect(jsonPath("$.banner.source").doesNotExist())
                .andExpect(jsonPath("$.shownBanner").doesNotExist());

        assertThat(jdbc.queryForList("SELECT action FROM admin_audit_logs ORDER BY id", String.class))
                .containsExactly("ARTIST_MEDIA_SET", "ARTIST_MEDIA_SET", "ARTIST_MEDIA_RELEASE");
        assertThat(artistRepository.findById(artist.getId()).orElseThrow().getBannerStatus())
                .isEqualTo(ArtistImageStatus.PENDING);
    }

    @Test
    void 쓸_수_없는_파일은_400이고_아무것도_바꾸거나_기록하지_않는다() throws Exception {
        stubFile("NC.jpg", "CC BY-NC 4.0", "작가", 800, 1000, "image/jpeg");
        stubFile("Portrait.jpg", CC_BY, "작가", 800, 1000, "image/jpeg");
        stubFile("Logo.svg", CC_BY, "작가", 2000, 1000, "image/svg+xml");
        when(wikimediaClient.findFileLicense("Missing.jpg")).thenReturn(Optional.empty());

        send(put("/api/admin/artists/{id}/photo", artist.getId()), "{\"fileName\":\"NC.jpg\"}")
                .andExpect(status().isBadRequest());
        send(put("/api/admin/artists/{id}/banner", artist.getId()), "{\"fileName\":\"Portrait.jpg\"}")
                .andExpect(status().isBadRequest());
        send(put("/api/admin/artists/{id}/photo", artist.getId()), "{\"fileName\":\"Logo.svg\"}")
                .andExpect(status().isBadRequest());
        send(put("/api/admin/artists/{id}/photo", artist.getId()), "{\"fileName\":\"Missing.jpg\"}")
                .andExpect(status().isBadRequest());
        send(put("/api/admin/artists/{id}/photo", artist.getId()), "{\"fileName\":\"a/b|c.jpg\"}")
                .andExpect(status().isBadRequest());
        send(put("/api/admin/artists/{id}/banner", artist.getId()), "{\"fileName\":\"Stage.jpg\",\"focusY\":101}")
                .andExpect(status().isBadRequest());
        // 자동 수집 사진은 잠금 해제 대상이 아님
        mockMvc.perform(delete("/api/admin/artists/{id}/photo", artist.getId())
                        .header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isBadRequest());

        Artist reloaded = artistRepository.findById(artist.getId()).orElseThrow();
        assertThat(reloaded.getImageFile()).isEqualTo("Auto.jpg");
        assertThat(reloaded.getImageSource()).isEqualTo(ArtistMediaSource.WIKIMEDIA);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM admin_audit_logs", Long.class)).isZero();
        verify(wikimediaClient, never()).findFileLicense("a/b|c.jpg");
    }

    @Test
    void 이름으로_검색하고_일반_회원은_접근할_수_없다() throws Exception {
        mockMvc.perform(get("/api/admin/artists").param("q", "지정 가수 " + artist.getItunesArtistId())
                        .header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(artist.getId()))
                .andExpect(jsonPath("$.items[0].imageSource").value("WIKIMEDIA"));

        User member = userRepository.save(new User(AuthTestClient.uniqueUsername("member"), "encoded"));
        mockMvc.perform(get("/api/admin/artists").header(HttpHeaders.AUTHORIZATION, bearer(member)))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/admin/artists/{id}/photo", artist.getId())
                        .header(HttpHeaders.AUTHORIZATION, bearer(member))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"fileName\":\"X.jpg\"}"))
                .andExpect(status().isForbidden());
        verify(wikimediaClient, never()).findFileLicense(anyString());
    }

    private void stubFile(String fileName, String license, String author, int width, int height, String mime) {
        when(wikimediaClient.findFileLicense(fileName)).thenReturn(Optional.of(new CommonsFile(fileName, author,
                license, "https://creativecommons.org/licenses/by/4.0", width, height, mime)));
    }

    private void stubPhotoLookup(long itunesId, String fileName) {
        when(wikimediaClient.findItemByAppleMusicArtistId(itunesId)).thenReturn(Optional.of("Q1"));
        when(wikimediaClient.findEntity("Q1")).thenReturn(Optional.of(new WikidataEntity("Q1", fileName, List.of(),
                List.of(), List.of(), List.of(), null, null)));
        stubFile(fileName, CC_BY, "다른 작가", 800, 1000, "image/jpeg");
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String body) throws Exception {
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private String bearer(User user) {
        return "Bearer " + jwtUtil.createJwtToken(user.getId());
    }
}
