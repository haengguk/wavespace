package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ProfilePickRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.AlbumService;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class ProfilePickApiIntegrationTests {

    private static final String PASSWORD = "right-password";
    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private AlbumService albumService;
    @Autowired
    private ProfilePickRepository profilePickRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User me;
    private User other;
    private long base;

    @BeforeEach
    void setUp() {
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        ItunesLookupStub.stubAnyAlbum(musicSearchService);
        base = SEQUENCE.addAndGet(1_000) * 10;
        me = userRepository.save(new User("pick-me-" + base, passwordEncoder.encode(PASSWORD)));
        other = userRepository.save(new User("pick-other-" + base, passwordEncoder.encode(PASSWORD)));
    }

    // 다른 테스트의 일괄 삭제가 FK에 막히지 않도록 최애 정리
    @AfterEach
    void tearDown() {
        profilePickRepository.deleteAllInBatch();
    }

    @Test
    void 곡과_앨범이_섞인_최애를_칸_순서대로_돌려준다() throws Exception {
        putPicks(me, """
                [{"position":3,"type":"ALBUM","itunesId":%d},
                 {"position":1,"type":"SONG","itunesId":%d},
                 {"position":4,"type":"SONG","itunesId":%d},
                 {"position":2,"type":"ALBUM","itunesId":%d}]
                """.formatted(base + 1, base + 2, base + 3, base + 4)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4))
                .andExpect(jsonPath("$[0].position").value(1))
                .andExpect(jsonPath("$[0].type").value("SONG"))
                .andExpect(jsonPath("$[0].itunesId").value(base + 2))
                .andExpect(jsonPath("$[0].songId").isNumber());

        mockMvc.perform(get("/api/users/" + me.getId() + "/picks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].position").value(1))
                .andExpect(jsonPath("$[0].type").value("SONG"))
                .andExpect(jsonPath("$[0].itunesId").value(base + 2))
                .andExpect(jsonPath("$[0].songId").isNumber())
                .andExpect(jsonPath("$[0].title").value("Test Song " + (base + 2)))
                .andExpect(jsonPath("$[0].artist").value("Test Artist"))
                .andExpect(jsonPath("$[0].releaseYear").value(2020))
                .andExpect(jsonPath("$[1].position").value(2))
                .andExpect(jsonPath("$[1].type").value("ALBUM"))
                .andExpect(jsonPath("$[1].itunesId").value(base + 4))
                .andExpect(jsonPath("$[1].songId").doesNotExist())
                .andExpect(jsonPath("$[1].title").value("Test Album " + (base + 4)))
                .andExpect(jsonPath("$[1].imageUrl").isNotEmpty())
                .andExpect(jsonPath("$[1].releaseYear").value(2021))
                .andExpect(jsonPath("$[2].position").value(3))
                .andExpect(jsonPath("$[2].type").value("ALBUM"))
                .andExpect(jsonPath("$[3].position").value(4))
                .andExpect(jsonPath("$[3].type").value("SONG"));
    }

    @Test
    void 전체_교체는_이전_최애를_지우고_같은_칸_번호와_대상을_다시_쓸_수_있다() throws Exception {
        putPicks(me, """
                [{"position":1,"type":"SONG","itunesId":%d},{"position":2,"type":"ALBUM","itunesId":%d}]
                """.formatted(base + 1, base + 2)).andExpect(status().isOk());

        // 칸 1의 곡을 칸 2로 옮기고 칸 1에는 새 앨범
        putPicks(me, """
                [{"position":1,"type":"ALBUM","itunesId":%d},{"position":2,"type":"SONG","itunesId":%d}]
                """.formatted(base + 2, base + 1)).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].type").value("ALBUM"))
                .andExpect(jsonPath("$[1].type").value("SONG"));

        assertThat(countPicks(me)).isEqualTo(2);

        putPicks(me, "[]").andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        assertThat(countPicks(me)).isZero();
        mockMvc.perform(get("/api/users/" + me.getId() + "/picks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void 교체는_내_최애에만_적용된다() throws Exception {
        putPicks(other, """
                [{"position":1,"type":"SONG","itunesId":%d}]
                """.formatted(base + 1)).andExpect(status().isOk());
        putPicks(me, """
                [{"position":1,"type":"SONG","itunesId":%d}]
                """.formatted(base + 1)).andExpect(status().isOk());
        putPicks(me, "[]").andExpect(status().isOk());

        assertThat(countPicks(me)).isZero();
        assertThat(countPicks(other)).isEqualTo(1);
    }

    @Test
    void 칸_번호_중복은_400이고_기존_최애가_그대로_남는다() throws Exception {
        putPicks(me, """
                [{"position":1,"type":"SONG","itunesId":%d}]
                """.formatted(base + 1)).andExpect(status().isOk());

        putPicks(me, """
                [{"position":2,"type":"SONG","itunesId":%d},{"position":2,"type":"ALBUM","itunesId":%d}]
                """.formatted(base + 5, base + 6))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        assertThat(countPicks(me)).isEqualTo(1);
    }

    @Test
    void 범위_밖_칸_번호와_5개_이상은_400이다() throws Exception {
        putPicks(me, """
                [{"position":0,"type":"SONG","itunesId":%d}]
                """.formatted(base + 1)).andExpect(status().isBadRequest());
        putPicks(me, """
                [{"position":5,"type":"SONG","itunesId":%d}]
                """.formatted(base + 1)).andExpect(status().isBadRequest());
        putPicks(me, """
                [{"position":1,"type":"SONG","itunesId":1},{"position":2,"type":"SONG","itunesId":2},
                 {"position":3,"type":"SONG","itunesId":3},{"position":4,"type":"SONG","itunesId":4},
                 {"position":5,"type":"SONG","itunesId":5}]
                """).andExpect(status().isBadRequest());

        assertThat(countPicks(me)).isZero();
    }

    @Test
    void 같은_대상을_두_칸에_넣으면_400이고_곡과_앨범은_번호가_같아도_다른_대상이다() throws Exception {
        putPicks(me, """
                [{"position":1,"type":"SONG","itunesId":%d},{"position":2,"type":"SONG","itunesId":%d}]
                """.formatted(base + 1, base + 1)).andExpect(status().isBadRequest());
        putPicks(me, """
                [{"position":1,"type":"ALBUM","itunesId":%d},{"position":2,"type":"ALBUM","itunesId":%d}]
                """.formatted(base + 1, base + 1)).andExpect(status().isBadRequest());

        putPicks(me, """
                [{"position":1,"type":"SONG","itunesId":%d},{"position":2,"type":"ALBUM","itunesId":%d}]
                """.formatted(base + 1, base + 1)).andExpect(status().isOk());
    }

    @Test
    void 종류나_번호가_빠지거나_잘못된_본문은_400이다() throws Exception {
        putPicks(me, """
                [{"position":1,"itunesId":%d}]
                """.formatted(base + 1)).andExpect(status().isBadRequest());
        putPicks(me, """
                [{"position":1,"type":"ARTIST","itunesId":%d}]
                """.formatted(base + 1)).andExpect(status().isBadRequest());
        putPicks(me, """
                [{"position":1,"type":"SONG"}]
                """).andExpect(status().isBadRequest());
        putPicks(me, "{}").andExpect(status().isBadRequest());
    }

    @Test
    void 존재하지_않는_곡이나_앨범은_400이고_기존_최애가_그대로_남는다() throws Exception {
        putPicks(me, """
                [{"position":1,"type":"SONG","itunesId":%d}]
                """.formatted(base + 1)).andExpect(status().isOk());
        long missing = base + 9;
        when(musicSearchService.lookupAlbum(anyLong())).thenReturn(Optional.empty());

        putPicks(me, """
                [{"position":1,"type":"ALBUM","itunesId":%d}]
                """.formatted(missing)).andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/users/" + me.getId() + "/picks"))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].type").value("SONG"));
    }

    @Test
    void 비로그인은_교체할_수_없고_조회는_할_수_있다() throws Exception {
        mockMvc.perform(put("/api/users/me/picks").contentType(MediaType.APPLICATION_JSON).content("[]"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/" + me.getId() + "/picks")).andExpect(status().isOk());
    }

    @Test
    void 없는_사용자와_탈퇴한_사용자의_최애는_404이다() throws Exception {
        mockMvc.perform(get("/api/users/" + Long.MAX_VALUE + "/picks")).andExpect(status().isNotFound());

        putPicks(other, """
                [{"position":1,"type":"SONG","itunesId":%d}]
                """.formatted(base + 1)).andExpect(status().isOk());
        withdraw(other).andExpect(status().isNoContent());

        mockMvc.perform(get("/api/users/" + other.getId() + "/picks")).andExpect(status().isNotFound());
    }

    @Test
    void 탈퇴하면_최애가_삭제되고_곡과_앨범_행은_남는다() throws Exception {
        putPicks(other, """
                [{"position":1,"type":"SONG","itunesId":%d},{"position":2,"type":"ALBUM","itunesId":%d}]
                """.formatted(base + 1, base + 2)).andExpect(status().isOk());
        putPicks(me, """
                [{"position":1,"type":"SONG","itunesId":%d}]
                """.formatted(base + 1)).andExpect(status().isOk());
        assertThat(countPicks(other)).isEqualTo(2);

        withdraw(other).andExpect(status().isNoContent());

        assertThat(countPicks(other)).isZero();
        assertThat(countPicks(me)).isEqualTo(1);
        assertThat(songRepository.findByItunesTrackId(base + 1)).isPresent();
        assertThat(albumRepository.findByItunesCollectionId(base + 2)).isPresent();
    }

    @Test
    void 내려간_곡과_앨범은_이미지_없이_제목만_보인다() throws Exception {
        putPicks(me, """
                [{"position":1,"type":"SONG","itunesId":%d},{"position":2,"type":"ALBUM","itunesId":%d}]
                """.formatted(base + 1, base + 2)).andExpect(status().isOk());
        jdbcTemplate.update("update songs set catalog_status = ?, image_url = 'https://example.test/s.jpg' "
                + "where itunes_track_id = ?", CatalogStatus.REMOVED.name(), base + 1);
        jdbcTemplate.update("update albums set catalog_status = ? where itunes_collection_id = ?",
                CatalogStatus.REMOVED.name(), base + 2);

        mockMvc.perform(get("/api/users/" + me.getId() + "/picks"))
                .andExpect(jsonPath("$[0].title").value("Test Song " + (base + 1)))
                .andExpect(jsonPath("$[0].imageUrl").doesNotExist())
                .andExpect(jsonPath("$[1].title").value("Test Album " + (base + 2)))
                .andExpect(jsonPath("$[1].imageUrl").doesNotExist());
    }

    @Test
    void DB_제약이_두_대상을_함께_가리키거나_둘_다_비는_행을_막는다() throws Exception {
        putPicks(me, """
                [{"position":1,"type":"SONG","itunesId":%d}]
                """.formatted(base + 7)).andExpect(status().isOk());
        Long songId = songRepository.findByItunesTrackId(base + 7).orElseThrow().getId();
        Long albumId = albumService.findOrCreate(base + 8).getId();

        List<String> bad = List.of(
                "insert into profile_picks (user_id, position, created_at) values (%d, 2, now())"
                        .formatted(me.getId()),
                "insert into profile_picks (user_id, position, song_id, album_id, created_at) values (%d, 2, %d, %d, now())"
                        .formatted(me.getId(), songId, albumId),
                "insert into profile_picks (user_id, position, song_id, created_at) values (%d, 5, %d, now())"
                        .formatted(me.getId(), songId),
                "insert into profile_picks (user_id, position, song_id, created_at) values (%d, 3, %d, now())"
                        .formatted(me.getId(), songId));
        for (String sql : bad) {
            assertThatThrownBy(() -> jdbcTemplate.update(sql)).isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    private ResultActions putPicks(User user, String body) throws Exception {
        return mockMvc.perform(put("/api/users/me/picks")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(user.getId()))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    }

    private ResultActions withdraw(User user) throws Exception {
        return mockMvc.perform(post("/api/users/me/withdrawal")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(user.getId()))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"currentPassword":"%s"}
                        """.formatted(PASSWORD)));
    }

    private int countPicks(User user) {
        return jdbcTemplate.queryForObject("select count(*) from profile_picks where user_id = ?", Integer.class,
                user.getId());
    }
}
