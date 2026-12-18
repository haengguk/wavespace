package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ReportRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.support.ItunesLookupStub;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class MusicListApiIntegrationTests {

    private static final String PASSWORD = "right-password";
    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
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
    private ArtistRepository artistRepository;
    @Autowired
    private ReportRepository reportRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private MusicSearchService musicSearchService;

    private User owner;
    private User other;
    private long base;

    @BeforeEach
    void setUp() {
        clearLists();
        ItunesLookupStub.stubAnyTrack(musicSearchService);
        ItunesLookupStub.stubAnyAlbum(musicSearchService);
        base = SEQUENCE.addAndGet(1_000) * 10;
        owner = userRepository.save(new User("list-owner-" + base, passwordEncoder.encode(PASSWORD)));
        other = userRepository.save(new User("list-other-" + base, passwordEncoder.encode(PASSWORD)));
    }

    // 다른 테스트의 일괄 삭제가 FK에 막히지 않도록 리스트 관련 행 정리
    @AfterEach
    void tearDown() {
        clearLists();
    }

    @Test
    void 리스트를_만들면_빈_상태로_저장되고_활동이_남는다() throws Exception {
        mockMvc.perform(authorized(post("/api/lists"), owner, """
                {"title":"  80년대 필수 앨범  ","description":" 설명 ","ranked":true}
                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("80년대 필수 앨범"))
                .andExpect(jsonPath("$.description").value("설명"))
                .andExpect(jsonPath("$.ranked").value(true))
                .andExpect(jsonPath("$.itemCount").value(0))
                .andExpect(jsonPath("$.owner.id").value(owner.getId()))
                .andExpect(jsonPath("$.items.length()").value(0));

        Integer activities = jdbcTemplate.queryForObject(
                "select count(*) from activities where type = 'LIST' and actor_id = ?", Integer.class, owner.getId());
        assertThat(activities).isEqualTo(1);
    }

    @Test
    void 제목이_없거나_너무_길면_400이고_비로그인은_401이다() throws Exception {
        mockMvc.perform(authorized(post("/api/lists"), owner, "{\"title\":\"  \"}")).andExpect(status().isBadRequest());
        mockMvc.perform(authorized(post("/api/lists"), owner, "{\"title\":\"" + "가".repeat(101) + "\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(post("/api/lists"), owner,
                        "{\"title\":\"제목\",\"description\":\"" + "가".repeat(1001) + "\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/lists").contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"제목\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 작성자만_수정하고_삭제할_수_있다() throws Exception {
        long listId = createList(owner, "원래 제목");
        addItem(owner, listId, "SONG", base + 1);

        mockMvc.perform(authorized(put("/api/lists/" + listId), other, "{\"title\":\"가로채기\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(authorized(delete("/api/lists/" + listId), other, null)).andExpect(status().isForbidden());
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), other, itemBody("SONG", base + 2, null)))
                .andExpect(status().isForbidden());
        mockMvc.perform(authorized(put("/api/lists/" + listId + "/items"), other, "[]"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/lists/" + listId)).andExpect(jsonPath("$.title").value("원래 제목"))
                .andExpect(jsonPath("$.itemCount").value(1));

        mockMvc.perform(authorized(put("/api/lists/" + listId), owner,
                        "{\"title\":\"새 제목\",\"description\":\"\",\"ranked\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("새 제목"))
                .andExpect(jsonPath("$.description").doesNotExist())
                .andExpect(jsonPath("$.ranked").value(true));
        mockMvc.perform(authorized(delete("/api/lists/" + listId), owner, null)).andExpect(status().isNoContent());
        mockMvc.perform(get("/api/lists/" + listId)).andExpect(status().isNotFound());
        mockMvc.perform(authorized(put("/api/lists/" + listId), owner, "{\"title\":\"삭제 뒤\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void 수정하면_updatedAt이_갱신되고_순위_여부를_보내지_않으면_유지된다() throws Exception {
        long listId = createList(owner, "제목");
        jdbcTemplate.update("update lists set updated_at = now() - interval '1 day', ranked = true where id = ?", listId);
        Timestamp before = jdbcTemplate.queryForObject("select updated_at from lists where id = ?",
                Timestamp.class, listId);

        mockMvc.perform(authorized(put("/api/lists/" + listId), owner, "{\"title\":\"바뀐 제목\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ranked").value(true));

        Timestamp after = jdbcTemplate.queryForObject("select updated_at from lists where id = ?",
                Timestamp.class, listId);
        assertThat(after).isAfter(before);
    }

    @Test
    void 항목을_추가하면_곡과_앨범_행이_만들어지고_맨_뒤에_붙는다() throws Exception {
        long listId = createList(owner, "섞은 리스트");
        assertThat(songRepository.findByItunesTrackId(base + 1)).isEmpty();
        assertThat(albumRepository.findByItunesCollectionId(base + 2)).isEmpty();

        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner,
                        itemBody("SONG", base + 1, "  첫 곡  ")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.position").value(1))
                .andExpect(jsonPath("$.type").value("SONG"))
                .andExpect(jsonPath("$.itunesId").value(base + 1))
                .andExpect(jsonPath("$.songId").isNumber())
                .andExpect(jsonPath("$.title").value("Test Song " + (base + 1)))
                .andExpect(jsonPath("$.note").value("첫 곡"));
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner, itemBody("ALBUM", base + 2, null)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.position").value(2))
                .andExpect(jsonPath("$.type").value("ALBUM"))
                .andExpect(jsonPath("$.songId").doesNotExist())
                .andExpect(jsonPath("$.imageUrl").isNotEmpty());

        assertThat(songRepository.findByItunesTrackId(base + 1)).isPresent();
        assertThat(albumRepository.findByItunesCollectionId(base + 2)).isPresent();
        mockMvc.perform(get("/api/lists/" + listId))
                .andExpect(jsonPath("$.itemCount").value(2))
                .andExpect(jsonPath("$.items[0].type").value("SONG"))
                .andExpect(jsonPath("$.items[0].genre").value("Pop"))
                .andExpect(jsonPath("$.items[0].averageRating").value(0.0))
                .andExpect(jsonPath("$.items[0].reviewCount").value(0))
                .andExpect(jsonPath("$.items[0].addedAt").isNotEmpty())
                .andExpect(jsonPath("$.items[1].type").value("ALBUM"))
                .andExpect(jsonPath("$.items[1].genre").value("Pop"));
    }

    @Test
    void 같은_곡이나_앨범을_다시_추가하면_409이고_곡과_앨범은_번호가_같아도_다른_대상이다() throws Exception {
        long listId = createList(owner, "중복 검사");
        addItem(owner, listId, "SONG", base + 1);

        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner, itemBody("SONG", base + 1, null)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner, itemBody("ALBUM", base + 1, null)))
                .andExpect(status().isCreated());

        assertThat(countItems(listId)).isEqualTo(2);
    }

    @Test
    void 항목은_100개까지이고_101번째는_400이다() throws Exception {
        long listId = createList(owner, "가득 찬 리스트");
        for (int index = 1; index <= 100; index++) {
            addItem(owner, listId, "SONG", base + index);
        }

        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner,
                        itemBody("SONG", base + 101, null)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        assertThat(countItems(listId)).isEqualTo(100);
        assertThat(jdbcTemplate.queryForObject("select item_count from lists where id = ?", Integer.class, listId))
                .isEqualTo(100);
    }

    @Test
    void 종류나_번호가_빠지거나_메모가_너무_길면_400이다() throws Exception {
        long listId = createList(owner, "잘못된 요청");

        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner, "{\"itunesId\":1}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner, "{\"type\":\"SONG\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner,
                        "{\"type\":\"VIDEO\",\"itunesId\":1}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner,
                        itemBody("SONG", base + 1, "가".repeat(301))))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(post("/api/lists/" + Long.MAX_VALUE + "/items"), owner,
                        itemBody("SONG", base + 1, null)))
                .andExpect(status().isNotFound());

        assertThat(countItems(listId)).isZero();
    }

    @Test
    void 등록된_아티스트를_담으면_리스트_상세_목록_카드_재배치에서_곡_앨범과_함께_보인다() throws Exception {
        Artist artist = artistRepository.save(new Artist(base + 50, "담긴 아티스트"));
        long listId = createList(owner, "아티스트 섞인 리스트");
        addItem(owner, listId, "ALBUM", base + 1);

        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner, itemBody("ARTIST", base + 50, "메모")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("ARTIST"))
                .andExpect(jsonPath("$.itunesId").value(base + 50))
                .andExpect(jsonPath("$.title").value("담긴 아티스트"))
                .andExpect(jsonPath("$.artist").doesNotExist())
                .andExpect(jsonPath("$.position").value(2));
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner, itemBody("ARTIST", base + 50, null)))
                .andExpect(status().isConflict());
        // 아티스트 화면에서 확인·등록되지 않은 아티스트는 담지 않음
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner, itemBody("ARTIST", base + 51, null)))
                .andExpect(status().isNotFound());

        String detail = mockMvc.perform(get("/api/lists/" + listId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itemCount").value(2))
                .andExpect(jsonPath("$.items[1].type").value("ARTIST"))
                .andExpect(jsonPath("$.items[1].note").value("메모"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long artistItemId = objectMapper.readTree(detail).get("items").get(1).get("itemId").asLong();
        long albumItemId = objectMapper.readTree(detail).get("items").get(0).get("itemId").asLong();

        // 카드 커버는 곡·앨범만(앨범 커버 1장). 아티스트가 섞여도 목록·프로필 카드가 깨지지 않음
        mockMvc.perform(get("/api/lists")).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].previewImages.length()").value(1));
        mockMvc.perform(get("/api/users/" + owner.getId() + "/lists")).andExpect(status().isOk());

        mockMvc.perform(authorized(put("/api/lists/" + listId + "/items"), owner, """
                [{"itemId":%d,"note":"앞으로"},{"itemId":%d}]
                """.formatted(artistItemId, albumItemId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].type").value("ARTIST"))
                .andExpect(jsonPath("$[0].note").value("앞으로"))
                .andExpect(jsonPath("$[1].type").value("ALBUM"));

        mockMvc.perform(authorized(get("/api/users/me/lists?type=ARTIST&itunesId=" + (base + 50)), owner, null))
                .andExpect(jsonPath("$[?(@.id == %d)].contains".formatted(listId)).value(true));
        assertThat(artist.getId()).isNotNull();
    }

    @Test
    void DB_제약이_아티스트와_다른_대상을_함께_가리키는_행과_같은_아티스트_중복을_막는다() throws Exception {
        Artist artist = artistRepository.save(new Artist(base + 60, "제약 아티스트"));
        long listId = createList(owner, "아티스트 제약");
        addItem(owner, listId, "SONG", base + 1);
        Long songId = songRepository.findByItunesTrackId(base + 1).orElseThrow().getId();
        addItem(owner, listId, "ARTIST", base + 60);

        List<String> bad = List.of(
                "insert into list_items (list_id, position, song_id, artist_id, created_at) values (%d, 9, %d, %d, now())"
                        .formatted(listId, songId, artist.getId()),
                "insert into list_items (list_id, position, artist_id, created_at) values (%d, 9, %d, now())"
                        .formatted(listId, artist.getId()),
                "insert into listen_later (user_id, song_id, artist_id, created_at) values (%d, %d, %d, now())"
                        .formatted(owner.getId(), songId, artist.getId()));
        for (String sql : bad) {
            assertThatThrownBy(() -> jdbcTemplate.update(sql)).isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    @Test
    void 아티스트를_나중에_듣기에_담고_빼며_상태와_목록에_곡과_함께_보인다() throws Exception {
        artistRepository.save(new Artist(base + 70, "나중에 들을 아티스트"));

        mockMvc.perform(authorized(put("/api/users/me/listen-later/song/" + (base + 1)), owner, null))
                .andExpect(status().isNoContent());
        mockMvc.perform(authorized(put("/api/users/me/listen-later/artist/" + (base + 70)), owner, null))
                .andExpect(status().isNoContent());
        // 멱등
        mockMvc.perform(authorized(put("/api/users/me/listen-later/artist/" + (base + 70)), owner, null))
                .andExpect(status().isNoContent());
        mockMvc.perform(authorized(put("/api/users/me/listen-later/artist/" + (base + 71)), owner, null))
                .andExpect(status().isNotFound());

        mockMvc.perform(authorized(get("/api/users/me/artists/" + (base + 70) + "/status"), owner, null))
                .andExpect(jsonPath("$.listenLater").value(true));
        mockMvc.perform(authorized(get("/api/users/me/artists/" + (base + 70) + "/status"), other, null))
                .andExpect(jsonPath("$.listenLater").value(false));
        mockMvc.perform(get("/api/users/" + owner.getId() + "/listen-later"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.content[0].target.type").value("ARTIST"))
                .andExpect(jsonPath("$.content[0].target.title").value("나중에 들을 아티스트"))
                .andExpect(jsonPath("$.content[1].target.type").value("SONG"));

        mockMvc.perform(authorized(delete("/api/users/me/listen-later/artist/" + (base + 70)), owner, null))
                .andExpect(status().isNoContent());
        mockMvc.perform(authorized(get("/api/users/me/artists/" + (base + 70) + "/status"), owner, null))
                .andExpect(jsonPath("$.listenLater").value(false));
    }

    @Test
    void 아티스트는_들은_기록과_대표_픽에_쓸_수_없어_400이다() throws Exception {
        artistRepository.save(new Artist(base + 80, "기록 불가 아티스트"));

        mockMvc.perform(authorized(post("/api/listens"), owner,
                        "{\"type\":\"ARTIST\",\"itunesId\":%d,\"listenedOn\":\"2026-11-30\"}".formatted(base + 80)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("아티스트는 들은 기록에 쓸 수 없습니다."));
        mockMvc.perform(authorized(put("/api/users/me/picks"), owner,
                        "[{\"position\":1,\"type\":\"ARTIST\",\"itunesId\":%d}]".formatted(base + 80)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("아티스트는 대표 픽에 쓸 수 없습니다."));
    }

    @Test
    void 재배치는_위치를_맞바꿔도_유니크에_걸리지_않고_빠진_항목은_삭제된다() throws Exception {
        long listId = createList(owner, "재배치");
        long first = addItem(owner, listId, "SONG", base + 1);
        long second = addItem(owner, listId, "ALBUM", base + 2);
        long third = addItem(owner, listId, "SONG", base + 3);
        long fourth = addItem(owner, listId, "SONG", base + 4);

        mockMvc.perform(authorized(put("/api/lists/" + listId + "/items"), owner, """
                [{"itemId":%d,"note":"  맨 앞  "},{"itemId":%d},{"itemId":%d,"note":"셋째"}]
                """.formatted(third, first, second)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].itemId").value(third))
                .andExpect(jsonPath("$[0].position").value(1))
                .andExpect(jsonPath("$[0].note").value("맨 앞"))
                .andExpect(jsonPath("$[1].itemId").value(first))
                .andExpect(jsonPath("$[1].position").value(2))
                .andExpect(jsonPath("$[2].itemId").value(second))
                .andExpect(jsonPath("$[2].position").value(3));

        mockMvc.perform(get("/api/lists/" + listId))
                .andExpect(jsonPath("$.itemCount").value(3))
                .andExpect(jsonPath("$.items[0].itemId").value(third))
                .andExpect(jsonPath("$.items[2].itemId").value(second));
        assertThat(jdbcTemplate.queryForList("select id from list_items where id = ?", fourth)).isEmpty();

        // 삭제로 비워진 위치 뒤에 새 항목이 이어 붙음
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), owner, itemBody("SONG", base + 5, null)))
                .andExpect(jsonPath("$.position").value(4));
    }

    @Test
    void 재배치는_이_리스트에_없는_항목과_중복_항목을_400으로_거부한다() throws Exception {
        long listId = createList(owner, "재배치 검증");
        long otherListId = createList(owner, "다른 리스트");
        long mine = addItem(owner, listId, "SONG", base + 1);
        long foreign = addItem(owner, otherListId, "SONG", base + 2);

        mockMvc.perform(authorized(put("/api/lists/" + listId + "/items"), owner,
                        "[{\"itemId\":%d},{\"itemId\":%d}]".formatted(mine, foreign)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(put("/api/lists/" + listId + "/items"), owner,
                        "[{\"itemId\":%d},{\"itemId\":%d}]".formatted(mine, mine)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(put("/api/lists/" + listId + "/items"), owner, "[{\"note\":\"번호 없음\"}]"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(put("/api/lists/" + listId + "/items"), owner,
                        "[{\"itemId\":%d,\"note\":\"%s\"}]".formatted(mine, "가".repeat(301))))
                .andExpect(status().isBadRequest());

        assertThat(countItems(listId)).isEqualTo(1);
        assertThat(countItems(otherListId)).isEqualTo(1);
    }

    @Test
    void 빈_배열로_재배치하면_모든_항목이_삭제되고_리스트는_다시_빈_리스트가_된다() throws Exception {
        long listId = createList(owner, "비우기");
        addItem(owner, listId, "SONG", base + 1);

        mockMvc.perform(authorized(put("/api/lists/" + listId + "/items"), owner, "[]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        assertThat(countItems(listId)).isZero();
        mockMvc.perform(get("/api/lists/" + listId)).andExpect(status().isNotFound());
    }

    @Test
    void 위치_유니크는_커밋_시점에_검사해_한_문장으로_맞바꿀_수_있다() throws Exception {
        long listId = createList(owner, "DB 제약");
        addItem(owner, listId, "SONG", base + 1);
        addItem(owner, listId, "SONG", base + 2);

        Map<String, Object> constraint = jdbcTemplate.queryForMap(
                "select condeferrable, condeferred from pg_constraint where conname = 'uk_list_items_position'");
        assertThat(constraint.get("condeferrable")).isEqualTo(true);
        assertThat(constraint.get("condeferred")).isEqualTo(true);

        jdbcTemplate.update("update list_items set position = 3 - position where list_id = ?", listId);

        assertThat(jdbcTemplate.queryForList(
                "select position from list_items where list_id = ? order by id", Integer.class, listId))
                .containsExactly(2, 1);
    }

    @Test
    void DB_제약이_두_대상을_함께_가리키거나_둘_다_비는_행과_같은_위치를_막는다() throws Exception {
        long listId = createList(owner, "대상 제약");
        addItem(owner, listId, "SONG", base + 1);
        Long songId = songRepository.findByItunesTrackId(base + 1).orElseThrow().getId();
        addItem(owner, listId, "ALBUM", base + 2);
        Long albumId = albumRepository.findByItunesCollectionId(base + 2).orElseThrow().getId();

        List<String> bad = List.of(
                "insert into list_items (list_id, position, created_at) values (%d, 9, now())".formatted(listId),
                "insert into list_items (list_id, position, song_id, album_id, created_at) values (%d, 9, %d, %d, now())"
                        .formatted(listId, songId, albumId),
                "insert into list_items (list_id, position, song_id, created_at) values (%d, 0, %d, now())"
                        .formatted(listId, songId));
        for (String sql : bad) {
            assertThatThrownBy(() -> jdbcTemplate.update(sql)).isInstanceOf(DataIntegrityViolationException.class);
        }
        // 같은 위치는 커밋 시점에 걸림. 자동 커밋 문장 하나가 곧 커밋
        assertThatThrownBy(() -> jdbcTemplate.update(
                "insert into list_items (list_id, position, song_id, created_at) select ?, 1, id, now() from songs "
                        + "where id <> ? limit 1", listId, songId))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void 빈_리스트는_작성자에게만_보이고_항목을_담으면_공개된다() throws Exception {
        long listId = createList(owner, "아직 비어 있음");

        mockMvc.perform(get("/api/lists/" + listId)).andExpect(status().isNotFound());
        mockMvc.perform(authorized(get("/api/lists/" + listId), other, null)).andExpect(status().isNotFound());
        mockMvc.perform(authorized(get("/api/lists/" + listId), owner, null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.itemCount").value(0));
        mockMvc.perform(get("/api/lists/" + listId + "/comments")).andExpect(status().isNotFound());
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/like"), other, null)).andExpect(status().isNotFound());
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/comments"), other, "{\"comment\":\"안녕\"}"))
                .andExpect(status().isNotFound());

        mockMvc.perform(get("/api/lists?sort=recent&size=50"))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(listId)).isEmpty());
        mockMvc.perform(get("/api/users/" + owner.getId() + "/lists"))
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(authorized(get("/api/users/" + owner.getId() + "/lists"), other, null))
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(authorized(get("/api/users/" + owner.getId() + "/lists"), owner, null))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(listId));

        addItem(owner, listId, "ALBUM", base + 1);

        mockMvc.perform(get("/api/lists/" + listId)).andExpect(status().isOk());
        mockMvc.perform(get("/api/lists?sort=recent&size=50"))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(listId)).isNotEmpty());
        mockMvc.perform(get("/api/users/" + owner.getId() + "/lists"))
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void 비공개_리스트는_항목이_있어도_작성자에게만_보이고_공개_목록과_피드에서_빠진다() throws Exception {
        mockMvc.perform(authorized(put("/api/users/" + owner.getId() + "/follow"), other, null))
                .andExpect(status().isNoContent());
        String body = mockMvc.perform(authorized(post("/api/lists"), owner, """
                        {"title":"혼자 듣기","private":true}
                        """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.private").value(true))
                .andExpect(jsonPath("$.pinned").value(false))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long listId = objectMapper.readTree(body).get("id").asLong();
        addItem(owner, listId, "SONG", base + 1);
        Long songId = songRepository.findByItunesTrackId(base + 1).orElseThrow().getId();

        mockMvc.perform(get("/api/lists/" + listId)).andExpect(status().isNotFound());
        mockMvc.perform(authorized(get("/api/lists/" + listId), other, null)).andExpect(status().isNotFound());
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/like"), other, null)).andExpect(status().isNotFound());
        mockMvc.perform(authorized(get("/api/lists/" + listId), owner, null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.private").value(true));
        mockMvc.perform(get("/api/lists?sort=recent&size=50"))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(listId)).isEmpty());
        mockMvc.perform(get("/api/songs/" + songId + "/lists")).andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(authorized(get("/api/users/" + owner.getId() + "/lists"), other, null))
                .andExpect(jsonPath("$.totalElements").value(0));
        mockMvc.perform(authorized(get("/api/users/" + owner.getId() + "/lists"), owner, null))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].private").value(true));
        mockMvc.perform(authorized(get("/api/feed"), other, null)).andExpect(jsonPath("$.items.length()").value(0));

        // 비공개 여부를 보내지 않은 수정은 기존 값 유지, 공개로 바꾸면 바로 보임
        mockMvc.perform(authorized(put("/api/lists/" + listId), owner, "{\"title\":\"혼자 듣기\"}"))
                .andExpect(jsonPath("$.private").value(true));
        mockMvc.perform(authorized(put("/api/lists/" + listId), owner, "{\"title\":\"함께 듣기\",\"private\":false}"))
                .andExpect(jsonPath("$.private").value(false));
        mockMvc.perform(get("/api/lists/" + listId)).andExpect(status().isOk());
    }

    @Test
    void 프로필의_리스트_수는_보는_사람에게_보이는_리스트만_센다() throws Exception {
        createList(owner, "아직 비어 있음");
        long hiddenId = createList(owner, "혼자 듣기");
        addItem(owner, hiddenId, "SONG", base + 1);
        mockMvc.perform(authorized(put("/api/lists/" + hiddenId), owner, "{\"title\":\"혼자 듣기\",\"private\":true}"))
                .andExpect(status().isOk());
        long publicId = createList(owner, "함께 듣기");
        addItem(owner, publicId, "SONG", base + 2);

        String profile = "/api/users/" + owner.getId();
        mockMvc.perform(get(profile)).andExpect(jsonPath("$.listCount").value(1));
        mockMvc.perform(authorized(get(profile), other, null)).andExpect(jsonPath("$.listCount").value(1));
        mockMvc.perform(authorized(get(profile), owner, null)).andExpect(jsonPath("$.listCount").value(3));
        mockMvc.perform(authorized(get("/api/users/me"), owner, null)).andExpect(jsonPath("$.listCount").value(3));

        mockMvc.perform(authorized(delete("/api/lists/" + publicId), owner, null)).andExpect(status().isNoContent());

        mockMvc.perform(get(profile)).andExpect(jsonPath("$.listCount").value(0));
        mockMvc.perform(authorized(get("/api/users/me"), owner, null)).andExpect(jsonPath("$.listCount").value(2));
    }

    @Test
    void 프로필에_고정한_리스트는_최근_고정순으로_앞에_놓이고_3개까지만_고정된다() throws Exception {
        long oldest = createList(owner, "오래된 리스트");
        long first = createList(owner, "먼저 고정");
        long second = createList(owner, "나중 고정");
        long latest = createList(owner, "최근 리스트");
        for (long listId : List.of(oldest, first, second, latest)) {
            addItem(owner, listId, "ALBUM", base + listId % 1000);
        }
        mockMvc.perform(authorized(put("/api/lists/" + first), owner, "{\"title\":\"먼저 고정\",\"pinned\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pinned").value(true));
        jdbcTemplate.update("update lists set pinned_at = pinned_at - interval '1 hour' where id = ?", first);
        mockMvc.perform(authorized(put("/api/lists/" + second), owner, "{\"title\":\"나중 고정\",\"pinned\":true}"))
                .andExpect(status().isOk());
        jdbcTemplate.update("update lists set updated_at = now() + interval '1 hour' where id = ?", latest);

        mockMvc.perform(get("/api/users/" + owner.getId() + "/lists"))
                .andExpect(jsonPath("$.content[0].id").value(second))
                .andExpect(jsonPath("$.content[0].pinned").value(true))
                .andExpect(jsonPath("$.content[1].id").value(first))
                .andExpect(jsonPath("$.content[2].id").value(latest))
                .andExpect(jsonPath("$.content[2].pinned").value(false))
                .andExpect(jsonPath("$.content[3].id").value(oldest));

        // 이미 고정된 리스트를 다시 저장해도 고정 시각과 순서 유지
        mockMvc.perform(authorized(put("/api/lists/" + first), owner, "{\"title\":\"먼저 고정!\",\"pinned\":true}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/users/" + owner.getId() + "/lists"))
                .andExpect(jsonPath("$.content[1].id").value(first));

        mockMvc.perform(authorized(put("/api/lists/" + latest), owner, "{\"title\":\"최근 리스트\",\"pinned\":true}"))
                .andExpect(status().isOk());
        mockMvc.perform(authorized(put("/api/lists/" + oldest), owner, "{\"title\":\"오래된 리스트\",\"pinned\":true}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(post("/api/lists"), owner, "{\"title\":\"새 리스트\",\"pinned\":true}"))
                .andExpect(status().isBadRequest());

        // 고정을 풀면 다른 리스트를 고정할 수 있음
        mockMvc.perform(authorized(put("/api/lists/" + first), owner, "{\"title\":\"먼저 고정\",\"pinned\":false}"))
                .andExpect(jsonPath("$.pinned").value(false));
        mockMvc.perform(authorized(put("/api/lists/" + oldest), owner, "{\"title\":\"오래된 리스트\",\"pinned\":true}"))
                .andExpect(status().isOk());
    }

    @Test
    void 탐색은_인기순과_최근순으로_정렬하고_설명과_앞_10개_커버를_준다() throws Exception {
        long popular = createList(owner, "인기 리스트");
        long recent = createList(owner, "최근 리스트");
        for (int index = 1; index <= 12; index++) {
            addItem(owner, popular, "ALBUM", base + index);
        }
        addItem(owner, recent, "ALBUM", base + 13);
        jdbcTemplate.update("update lists set description = ? where id = ?", "실험 음악 입문", popular);
        jdbcTemplate.update("update lists set like_count = 7, updated_at = now() - interval '2 day' where id = ?", popular);
        jdbcTemplate.update("update lists set like_count = 1 where id = ?", recent);

        mockMvc.perform(get("/api/lists?sort=popular"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(popular))
                .andExpect(jsonPath("$.content[0].itemCount").value(12))
                .andExpect(jsonPath("$.content[0].description").value("실험 음악 입문"))
                .andExpect(jsonPath("$.content[0].likeCount").value(7))
                .andExpect(jsonPath("$.content[0].owner.username").value(owner.getUsername()))
                .andExpect(jsonPath("$.content[0].previewImages.length()").value(10))
                .andExpect(jsonPath("$.content[1].id").value(recent))
                .andExpect(jsonPath("$.content[1].description").doesNotExist())
                .andExpect(jsonPath("$.content[1].previewImages.length()").value(1));
        mockMvc.perform(get("/api/lists?sort=recent"))
                .andExpect(jsonPath("$.content[0].id").value(recent))
                .andExpect(jsonPath("$.content[1].id").value(popular));
        mockMvc.perform(get("/api/lists")).andExpect(jsonPath("$.content[0].id").value(popular));
        mockMvc.perform(get("/api/lists?sort=hot")).andExpect(status().isBadRequest());
    }

    @Test
    void 제목_검색은_공개_리스트만_앞부분_일치를_먼저_대소문자_없이_찾는다() throws Exception {
        long contains = createList(owner, "나의 Indie 명반");
        long prefix = createList(other, "indie 입문");
        long popularContains = createList(owner, "새벽 INDIE 모음");
        long hidden = createList(owner, "비공개 indie");
        long empty = createList(owner, "빈 indie");
        long deleted = createList(owner, "지운 indie");
        long unrelated = createList(owner, "재즈 입문");
        addItem(other, prefix, "ALBUM", base + 1);
        for (long listId : List.of(contains, popularContains, hidden, deleted, unrelated)) {
            addItem(owner, listId, "ALBUM", base + listId);
        }
        jdbcTemplate.update("update lists set like_count = 9 where id = ?", popularContains);
        jdbcTemplate.update("update lists set like_count = 3 where id = ?", contains);
        jdbcTemplate.update("update lists set is_private = true where id = ?", hidden);
        jdbcTemplate.update("update lists set deleted_at = now() where id = ?", deleted);

        mockMvc.perform(get("/api/lists/search").param("q", " InDiE "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].id").value(prefix))
                .andExpect(jsonPath("$[0].owner.username").value(other.getUsername()))
                .andExpect(jsonPath("$[1].id").value(popularContains))
                .andExpect(jsonPath("$[2].id").value(contains))
                .andExpect(jsonPath("$[2].previewImages.length()").value(1));
        mockMvc.perform(get("/api/lists/search").param("q", "indie").param("size", "1"))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(prefix));
        assertThat(jdbcTemplate.queryForObject("select item_count from lists where id = ?", Integer.class, empty))
                .isZero();
    }

    @Test
    void 제목_검색은_빈_검색어와_너무_긴_검색어에_빈_배열이고_와일드카드를_글자로_찾는다() throws Exception {
        long percent = createList(owner, "100% 라이브");
        long plain = createList(owner, "1000 라이브");
        addItem(owner, percent, "SONG", base + 1);
        addItem(owner, plain, "SONG", base + 2);

        mockMvc.perform(get("/api/lists/search").param("q", "0%"))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(percent));
        mockMvc.perform(get("/api/lists/search").param("q", "1_0"))
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/lists/search").param("q", "   "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/lists/search"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/lists/search").param("q", "라".repeat(101)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void 좋아요는_토글되고_카운터와_내_좋아요_여부에_반영된다() throws Exception {
        long listId = createList(owner, "좋아요 대상");
        addItem(owner, listId, "SONG", base + 1);

        mockMvc.perform(authorized(post("/api/lists/" + listId + "/like"), other, null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liked").value(true))
                .andExpect(jsonPath("$.likeCount").value(1));
        mockMvc.perform(authorized(get("/api/lists/" + listId), other, null))
                .andExpect(jsonPath("$.liked").value(true))
                .andExpect(jsonPath("$.likeCount").value(1));
        mockMvc.perform(get("/api/lists/" + listId)).andExpect(jsonPath("$.liked").value(false));

        mockMvc.perform(authorized(post("/api/lists/" + listId + "/like"), other, null))
                .andExpect(jsonPath("$.liked").value(false))
                .andExpect(jsonPath("$.likeCount").value(0));
        mockMvc.perform(post("/api/lists/" + listId + "/like")).andExpect(status().isUnauthorized());
    }

    @Test
    void 댓글을_쓰고_고치고_지우면_댓글_수가_따라가고_작성자만_고칠_수_있다() throws Exception {
        long listId = createList(owner, "댓글 대상");
        addItem(owner, listId, "SONG", base + 1);

        MockHttpServletRequestBuilder create = post("/api/lists/" + listId + "/comments");
        String body = mockMvc.perform(authorized(create, other, "{\"comment\":\"  좋은 리스트  \"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.content").value("좋은 리스트"))
                .andExpect(jsonPath("$.userId").value(other.getId()))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long commentId = objectMapper.readTree(body).get("id").asLong();
        assertThat(commentCount(listId)).isEqualTo(1);

        mockMvc.perform(get("/api/lists/" + listId + "/comments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].username").value(other.getUsername()));

        mockMvc.perform(authorized(put("/api/lists/" + listId + "/comments/" + commentId), owner,
                        "{\"comment\":\"가로채기\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(authorized(delete("/api/lists/" + listId + "/comments/" + commentId), owner, null))
                .andExpect(status().isForbidden());
        mockMvc.perform(authorized(put("/api/lists/" + listId + "/comments/" + commentId), other,
                        "{\"comment\":\"수정함\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("수정함"));
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/comments"), other, "{\"comment\":\"  \"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/comments"), other,
                        "{\"comment\":\"" + "가".repeat(501) + "\"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(authorized(delete("/api/lists/" + listId + "/comments/" + commentId), other, null))
                .andExpect(status().isNoContent());
        assertThat(commentCount(listId)).isZero();
        mockMvc.perform(get("/api/lists/" + listId + "/comments")).andExpect(jsonPath("$.content.length()").value(0));
        mockMvc.perform(authorized(delete("/api/lists/" + listId + "/comments/" + commentId), other, null))
                .andExpect(status().isNotFound());
    }

    @Test
    void 다른_리스트의_댓글_번호로는_고치거나_지울_수_없다() throws Exception {
        long listId = createList(owner, "댓글 리스트 A");
        long otherListId = createList(owner, "댓글 리스트 B");
        addItem(owner, listId, "SONG", base + 1);
        addItem(owner, otherListId, "SONG", base + 2);
        String body = mockMvc.perform(authorized(post("/api/lists/" + listId + "/comments"), other,
                        "{\"comment\":\"A의 댓글\"}"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long commentId = objectMapper.readTree(body).get("id").asLong();

        mockMvc.perform(authorized(put("/api/lists/" + otherListId + "/comments/" + commentId), other,
                        "{\"comment\":\"B에서 수정\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(authorized(delete("/api/lists/" + otherListId + "/comments/" + commentId), other, null))
                .andExpect(status().isBadRequest());
        assertThat(commentCount(listId)).isEqualTo(1);
        assertThat(commentCount(otherListId)).isZero();
    }

    @Test
    void 리스트를_만들어도_친구_피드와_프로필_최근_활동에는_나오지_않는다() throws Exception {
        mockMvc.perform(authorized(put("/api/users/" + owner.getId() + "/follow"), other, null))
                .andExpect(status().isNoContent());
        long listId = createList(owner, "채운 리스트");
        for (int index = 1; index <= 5; index++) {
            addItem(owner, listId, "ALBUM", base + index);
        }

        mockMvc.perform(authorized(get("/api/feed"), other, null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));
        mockMvc.perform(get("/api/users/" + owner.getId() + "/activities"))
                .andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void 곡과_앨범_상세용_담긴_리스트는_공개_리스트만_인기순으로_준다() throws Exception {
        long first = createList(owner, "많이 좋아요");
        long second = createList(other, "적게 좋아요");
        long empty = createList(owner, "비어 있음");
        addItem(owner, first, "SONG", base + 1);
        addItem(owner, first, "ALBUM", base + 2);
        addItem(other, second, "SONG", base + 1);
        jdbcTemplate.update("update lists set like_count = 5 where id = ?", first);
        Long songId = songRepository.findByItunesTrackId(base + 1).orElseThrow().getId();

        mockMvc.perform(get("/api/songs/" + songId + "/lists?size=3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(first))
                .andExpect(jsonPath("$[1].id").value(second));
        mockMvc.perform(get("/api/songs/" + songId + "/lists?size=1")).andExpect(jsonPath("$.length()").value(1));
        mockMvc.perform(get("/api/albums/" + (base + 2) + "/lists"))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(first));
        mockMvc.perform(get("/api/albums/" + (base + 99) + "/lists")).andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/songs/" + Long.MAX_VALUE + "/lists")).andExpect(jsonPath("$.length()").value(0));
        assertThat(empty).isNotEqualTo(first);
    }

    @Test
    void 아티스트_상세용_담긴_리스트는_곡_앨범_아티스트_중_하나라도_든_공개_리스트를_한_번씩_인기순으로_준다() throws Exception {
        long artistId = base + 50;
        artistRepository.save(new Artist(artistId, "담긴 아티스트"));
        long withSong = createList(owner, "곡만 든 리스트");
        addItem(owner, withSong, "SONG", base + 1);
        long withAlbum = createList(other, "앨범만 든 리스트");
        addItem(other, withAlbum, "ALBUM", base + 2);
        long withArtist = createList(owner, "아티스트가 든 리스트");
        addItem(owner, withArtist, "ARTIST", artistId);
        long withAll = createList(other, "셋이 함께 든 리스트");
        addItem(other, withAll, "SONG", base + 1);
        addItem(other, withAll, "ALBUM", base + 2);
        addItem(other, withAll, "ARTIST", artistId);
        linkToArtist(base + 1, base + 2, artistId);
        setLikeCount(withAll, 9);
        setLikeCount(withAlbum, 7);
        setLikeCount(withArtist, 5);
        setLikeCount(withSong, 3);

        assertThat(listIdsByArtist("담긴 아티스트", artistId, 20))
                .containsExactly(withAll, withAlbum, withArtist, withSong);
        // 찾는 기준은 주소의 이름이 아니라 iTunes 아티스트 ID
        assertThat(listIdsByArtist("다른 이름", artistId, 20))
                .containsExactly(withAll, withAlbum, withArtist, withSong);
        assertThat(listIdsByArtist("담긴 아티스트", artistId, 2)).containsExactly(withAll, withAlbum);
        assertThat(listIdsByArtist("담긴 아티스트", artistId, null)).hasSize(3);
        mockMvc.perform(get("/api/artists/{name}/lists", "담긴 아티스트").param("artistId", String.valueOf(artistId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("셋이 함께 든 리스트"))
                .andExpect(jsonPath("$[0].itemCount").value(3))
                .andExpect(jsonPath("$[0].owner.id").value(other.getId()));
    }

    @Test
    void 아티스트_상세용_담긴_리스트는_비공개와_빈_리스트와_같은_이름의_다른_아티스트를_뺀다() throws Exception {
        long artistId = base + 50;
        long namesakeId = base + 51;
        artistRepository.save(new Artist(artistId, "같은 이름"));
        artistRepository.save(new Artist(namesakeId, "같은 이름"));
        long visible = createList(owner, "보이는 리스트");
        addItem(owner, visible, "ARTIST", artistId);
        long hidden = createList(owner, "비공개 리스트");
        addItem(owner, hidden, "ARTIST", artistId);
        jdbcTemplate.update("update lists set is_private = true where id = ?", hidden);
        long emptied = createList(owner, "비운 리스트");
        addItem(owner, emptied, "ARTIST", artistId);
        mockMvc.perform(authorized(put("/api/lists/" + emptied + "/items"), owner, "[]")).andExpect(status().isOk());
        long namesake = createList(other, "동명이인 리스트");
        addItem(other, namesake, "ARTIST", namesakeId);
        addItem(other, namesake, "SONG", base + 1);
        addItem(other, namesake, "ALBUM", base + 2);
        linkToArtist(base + 1, base + 2, namesakeId);

        assertThat(listIdsByArtist("같은 이름", artistId, 20)).containsExactly(visible);
        assertThat(listIdsByArtist("같은 이름", namesakeId, 20)).containsExactly(namesake);
        assertThat(listIdsByArtist("없는 아티스트", Long.MAX_VALUE, 20)).isEmpty();
        mockMvc.perform(get("/api/artists/{name}/lists", "같은 이름")).andExpect(status().isBadRequest());
    }

    @Test
    void 내_리스트_조회는_곡_앨범이_담겼는지_contains로_표시한다() throws Exception {
        long withSong = createList(owner, "곡이 있음");
        long withoutSong = createList(owner, "곡이 없음");
        long empty = createList(owner, "비어 있음");
        addItem(owner, withSong, "SONG", base + 1);
        addItem(owner, withoutSong, "ALBUM", base + 1);
        createList(other, "남의 리스트");

        mockMvc.perform(authorized(get("/api/users/me/lists?type=SONG&itunesId=" + (base + 1)), owner, null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[?(@.id == %d)].contains".formatted(withSong)).value(true))
                .andExpect(jsonPath("$[?(@.id == %d)].contains".formatted(withoutSong)).value(false))
                .andExpect(jsonPath("$[?(@.id == %d)].contains".formatted(empty)).value(false))
                .andExpect(jsonPath("$[?(@.id == %d)].itemCount".formatted(withSong)).value(1));
        mockMvc.perform(authorized(get("/api/users/me/lists?type=ALBUM&itunesId=" + (base + 1)), owner, null))
                .andExpect(jsonPath("$[?(@.id == %d)].contains".formatted(withoutSong)).value(true))
                .andExpect(jsonPath("$[?(@.id == %d)].contains".formatted(withSong)).value(false));
        mockMvc.perform(authorized(get("/api/users/me/lists?type=SONG&itunesId=" + (base + 777)), owner, null))
                .andExpect(jsonPath("$[?(@.contains == true)]").isEmpty());
        mockMvc.perform(authorized(get("/api/users/me/lists"), owner, null))
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[?(@.contains == true)]").isEmpty());
        mockMvc.perform(authorized(get("/api/users/me/lists?type=SONG"), owner, null))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/users/me/lists")).andExpect(status().isUnauthorized());
    }

    @Test
    void 내_리스트_조회는_배너와_앞_4개_커버를_준다() throws Exception {
        long withBanner = createList(owner, "배너가 있음");
        long covers = createList(owner, "커버만 있음");
        long empty = createList(owner, "비어 있음");
        addItem(owner, withBanner, "ALBUM", base + 1);
        for (int index = 1; index <= 5; index++) {
            addItem(owner, covers, "ALBUM", base + index);
        }
        jdbcTemplate.update("update lists set banner_key = ? where id = ?", "lists/banner.webp", withBanner);

        mockMvc.perform(authorized(get("/api/users/me/lists?type=SONG&itunesId=" + (base + 1)), owner, null))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)].bannerPath".formatted(withBanner)).value("lists/banner.webp"))
                .andExpect(jsonPath("$[?(@.id == %d)].previewImages[*]".formatted(withBanner), hasSize(1)))
                .andExpect(jsonPath("$[?(@.id == %d)].bannerPath".formatted(covers), contains(nullValue())))
                .andExpect(jsonPath("$[?(@.id == %d)].previewImages[*]".formatted(covers), hasSize(4)))
                .andExpect(jsonPath("$[?(@.id == %d)].previewImages[*]".formatted(empty), hasSize(0)));
    }

    @Test
    void 리스트와_리스트_댓글을_신고하면_접수되고_내_것과_보이지_않는_것은_거부된다() throws Exception {
        long listId = createList(owner, "신고 대상");
        long emptyListId = createList(owner, "비어 있는 신고 대상");
        addItem(owner, listId, "SONG", base + 1);
        String body = mockMvc.perform(authorized(post("/api/lists/" + listId + "/comments"), owner,
                        "{\"comment\":\"내 댓글\"}"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long ownCommentId = objectMapper.readTree(body).get("id").asLong();
        body = mockMvc.perform(authorized(post("/api/lists/" + listId + "/comments"), other,
                        "{\"comment\":\"신고할 댓글\"}"))
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        long commentId = objectMapper.readTree(body).get("id").asLong();
        User reporter = userRepository.save(new User("list-reporter-" + base, "encoded"));

        report(reporter, "LIST", listId).andExpect(status().isCreated())
                .andExpect(jsonPath("$.targetType").value("LIST"))
                .andExpect(jsonPath("$.status").value("RECEIVED"));
        report(reporter, "LIST_COMMENT", commentId).andExpect(status().isCreated())
                .andExpect(jsonPath("$.targetType").value("LIST_COMMENT"));
        report(reporter, "LIST", listId).andExpect(status().isConflict());

        report(owner, "LIST", listId).andExpect(status().isBadRequest());
        report(owner, "LIST_COMMENT", commentId).andExpect(status().isCreated());
        report(other, "LIST_COMMENT", ownCommentId).andExpect(status().isCreated());
        report(other, "LIST_COMMENT", commentId).andExpect(status().isBadRequest());
        report(other, "LIST", emptyListId).andExpect(status().isNotFound());
        report(reporter, "LIST", Long.MAX_VALUE).andExpect(status().isNotFound());
        report(reporter, "LIST_COMMENT", Long.MAX_VALUE).andExpect(status().isNotFound());

        mockMvc.perform(authorized(delete("/api/lists/" + listId), owner, null)).andExpect(status().isNoContent());
        report(other, "LIST", listId).andExpect(status().isNotFound());
    }

    @Test
    void 탈퇴하면_리스트_좋아요만_지워지고_카운터가_되돌려지며_리스트와_댓글은_남는다() throws Exception {
        long ownListId = createList(other, "탈퇴자의 리스트");
        long listId = createList(owner, "남는 리스트");
        addItem(other, ownListId, "SONG", base + 1);
        addItem(owner, listId, "SONG", base + 2);
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/like"), other, null)).andExpect(status().isOk());
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/like"), owner, null)).andExpect(status().isOk());
        mockMvc.perform(authorized(post("/api/lists/" + listId + "/comments"), other, "{\"comment\":\"남는 댓글\"}"))
                .andExpect(status().isCreated());
        assertThat(likeCount(listId)).isEqualTo(2);

        mockMvc.perform(authorized(post("/api/users/me/withdrawal"), other,
                        "{\"currentPassword\":\"%s\"}".formatted(PASSWORD)))
                .andExpect(status().isNoContent());

        assertThat(likeCount(listId)).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject("select count(*) from list_likes where list_id = ?", Integer.class,
                listId)).isEqualTo(1);
        assertThat(jdbcTemplate.queryForObject("select count(*) from list_likes where user_id = ?", Integer.class,
                other.getId())).isZero();
        assertThat(commentCount(listId)).isEqualTo(1);
        mockMvc.perform(get("/api/lists/" + ownListId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.owner.username").value("탈퇴한 사용자"));
        mockMvc.perform(get("/api/lists/" + listId + "/comments"))
                .andExpect(jsonPath("$.content[0].username").value("탈퇴한 사용자"));
        // 탈퇴자의 목록 조회는 없는 사용자와 같게 404
        mockMvc.perform(get("/api/users/" + other.getId() + "/lists")).andExpect(status().isNotFound());
    }

    @Test
    void 없는_사용자의_리스트_목록은_404이다() throws Exception {
        mockMvc.perform(get("/api/users/" + Long.MAX_VALUE + "/lists")).andExpect(status().isNotFound());
    }

    private long createList(User user, String title) throws Exception {
        String body = mockMvc.perform(authorized(post("/api/lists"), user,
                        "{\"title\":\"%s\"}".formatted(title)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        return objectMapper.readTree(body).get("id").asLong();
    }

    private long addItem(User user, long listId, String type, long itunesId) throws Exception {
        String body = mockMvc.perform(authorized(post("/api/lists/" + listId + "/items"), user,
                        itemBody(type, itunesId, null)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode node = objectMapper.readTree(body);
        return node.get("itemId").asLong();
    }

    private String itemBody(String type, long itunesId, String note) {
        String noteJson = note == null ? "" : ",\"note\":\"" + note + "\"";
        return "{\"type\":\"%s\",\"itunesId\":%d%s}".formatted(type, itunesId, noteJson);
    }

    private ResultActions report(User reporter, String targetType, long targetId) throws Exception {
        return mockMvc.perform(authorized(post("/api/reports"), reporter,
                "{\"targetType\":\"%s\",\"targetId\":%d,\"reason\":\"SPAM\"}".formatted(targetType, targetId)));
    }

    private MockHttpServletRequestBuilder authorized(MockHttpServletRequestBuilder builder, User user, String body) {
        builder.header(HttpHeaders.AUTHORIZATION, "Bearer " + jwtUtil.createJwtToken(user.getId()));
        if (body != null) {
            builder.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return builder;
    }

    // 가짜 iTunes 조회는 모든 곡·앨범에 같은 아티스트 번호를 주므로, 담은 뒤 이 테스트의 아티스트로 바꿈
    private void linkToArtist(long itunesTrackId, long itunesCollectionId, long itunesArtistId) {
        jdbcTemplate.update("update songs set itunes_artist_id = ? where itunes_track_id = ?",
                itunesArtistId, itunesTrackId);
        jdbcTemplate.update("update albums set itunes_artist_id = ? where itunes_collection_id = ?",
                itunesArtistId, itunesCollectionId);
    }

    private void setLikeCount(long listId, int likeCount) {
        jdbcTemplate.update("update lists set like_count = ? where id = ?", likeCount, listId);
    }

    private List<Long> listIdsByArtist(String name, long itunesArtistId, Integer size) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/artists/{name}/lists", name)
                .param("artistId", String.valueOf(itunesArtistId));
        if (size != null) {
            request.param("size", String.valueOf(size));
        }
        String body = mockMvc.perform(request).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        List<Long> ids = new ArrayList<>();
        objectMapper.readTree(body).forEach(list -> ids.add(list.get("id").asLong()));
        return ids;
    }

    private int countItems(long listId) {
        return jdbcTemplate.queryForObject("select count(*) from list_items where list_id = ?", Integer.class, listId);
    }

    private int commentCount(long listId) {
        return jdbcTemplate.queryForObject("select comment_count from lists where id = ?", Integer.class, listId);
    }

    private int likeCount(long listId) {
        return jdbcTemplate.queryForObject("select like_count from lists where id = ?", Integer.class, listId);
    }

    private void clearLists() {
        reportRepository.deleteAll(reportRepository.findAll().stream()
                .filter(report -> report.getTargetType().name().startsWith("LIST"))
                .toList());
        jdbcTemplate.update("delete from list_comments");
        jdbcTemplate.update("delete from list_likes");
        jdbcTemplate.update("delete from list_items");
        jdbcTemplate.update("delete from listen_later where artist_id is not null");
        jdbcTemplate.update("delete from activities where list_id is not null");
        jdbcTemplate.update("delete from lists");
    }
}
