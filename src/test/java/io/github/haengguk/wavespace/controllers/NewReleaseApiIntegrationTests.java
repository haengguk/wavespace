package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.ItunesResponseDto.ItunesResultDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.RecordType;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class NewReleaseApiIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 500);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private CacheManager cacheManager;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private SongRepository songRepository;

    private final Map<Long, String> otherAlbumStatuses = new HashMap<>();
    private final List<Map<String, Object>> otherChartEntries = new ArrayList<>();
    private final List<Long> userIds = new ArrayList<>();
    private final List<Long> collectionIds = new ArrayList<>();
    private final List<Long> trackIds = new ArrayList<>();
    private LocalDate today;

    @BeforeEach
    void setUp() {
        today = LocalDate.now(clock);
        // 다른 테스트가 남긴 앨범과 앨범 차트가 목록·순서에 끼어들지 않게 이번 테스트 동안만 뺌
        jdbcTemplate.query("select id, catalog_status from albums where catalog_status <> 'REMOVED'",
                rs -> {
                    otherAlbumStatuses.put(rs.getLong("id"), rs.getString("catalog_status"));
                });
        jdbcTemplate.update("update albums set catalog_status = 'REMOVED' where catalog_status <> 'REMOVED'");
        otherChartEntries.addAll(jdbcTemplate.queryForList("select * from chart_entries where chart_type = 'ALBUMS'"));
        jdbcTemplate.update("delete from chart_entries where chart_type = 'ALBUMS'");
        cacheManager.getCache(CacheConfig.NEW_RELEASES).clear();
    }

    @AfterEach
    void tearDown() {
        userIds.forEach(id -> jdbcTemplate.update("delete from reviews where user_id = ?", id));
        userIds.forEach(id -> jdbcTemplate.update("delete from users where id = ?", id));
        trackIds.forEach(id -> jdbcTemplate.update("delete from songs where itunes_track_id = ?", id));
        jdbcTemplate.update("delete from chart_entries where chart_type = 'ALBUMS'");
        collectionIds.forEach(id -> jdbcTemplate.update("delete from albums where itunes_collection_id = ?", id));
        otherAlbumStatuses.forEach((id, status) ->
                jdbcTemplate.update("update albums set catalog_status = ? where id = ?", status, id));
        otherChartEntries.forEach(row -> jdbcTemplate.update(
                "insert into chart_entries (id, country, chart_type, rank, song_id, itunes_collection_id, title, "
                        + "artist_name, image_url, store_url, fetched_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                row.get("id"), row.get("country"), row.get("chart_type"), row.get("rank"), row.get("song_id"),
                row.get("itunes_collection_id"), row.get("title"), row.get("artist_name"), row.get("image_url"),
                row.get("store_url"), row.get("fetched_at")));
        otherAlbumStatuses.clear();
        otherChartEntries.clear();
        userIds.clear();
        collectionIds.clear();
        trackIds.clear();
        cacheManager.getCache(CacheConfig.NEW_RELEASES).clear();
    }

    @Test
    void 화제순은_발매_후_반응_KR_차트_US_차트_발매일_순이다() throws Exception {
        long user = saveUser();
        long otherUser = saveUser();
        Album reacted = saveAlbum("반응 많은 앨범", today.minusDays(3), RecordType.ALBUM, "K-Pop");
        Album krCharted = saveAlbum("KR 차트 앨범", today.minusDays(10), RecordType.EP, "K-Pop");
        Album usCharted = saveAlbum("US 차트 앨범", today.minusDays(12), RecordType.ALBUM, "Rock");
        Album recent = saveAlbum("최근 앨범", today.minusDays(1), RecordType.ALBUM, "Rock");
        Album older = saveAlbum("조금 지난 앨범", today.minusDays(20), RecordType.ALBUM, "Rock");
        reviewAlbum(user, reacted, today.atTime(9, 0));
        Song track = saveTrack(reacted);
        reviewSong(otherUser, track, today.minusDays(2).atTime(12, 0));
        // 발매 전 선공개 곡 평가는 반응으로 치지 않음
        reviewSong(user, track, today.minusDays(5).atTime(12, 0));
        chart("KR", 5, krCharted);
        chart("US", 3, usCharted);
        chart("US", 1, krCharted);

        JsonNode body = newReleases();

        assertThat(titles(body)).containsExactly("반응 많은 앨범", "KR 차트 앨범", "US 차트 앨범", "최근 앨범", "조금 지난 앨범");
        JsonNode first = body.get("items").get(0);
        assertThat(first.get("itunesCollectionId").asLong()).isEqualTo(reacted.getItunesCollectionId());
        assertThat(first.get("ratingCount").asInt()).isEqualTo(2);
        assertThat(first.get("chartRank").isNull()).isTrue();
        assertThat(first.get("releaseDate").asText()).isEqualTo(today.minusDays(3).toString());
        assertThat(first.get("recordType").asText()).isEqualTo("ALBUM");
        assertThat(first.get("genre").asText()).isEqualTo("K-Pop");
        assertThat(first.get("artist").asText()).isEqualTo("가수");
        assertThat(first.get("imageUrl").asText()).isEqualTo("https://example.com/art.jpg");
        JsonNode second = body.get("items").get(1);
        assertThat(second.get("chartRank").asInt()).isEqualTo(5);
        assertThat(second.get("recordType").asText()).isEqualTo("EP");
        assertThat(body.get("items").get(2).get("chartRank").isNull()).isTrue();
        assertThat(body.get("sort").asText()).isEqualTo("hot");
        assertThat(body.get("type").asText()).isEqualTo("album");
        assertThat(body.get("from").asText()).isEqualTo(today.minusDays(28).toString());
        assertThat(body.get("to").asText()).isEqualTo(today.toString());
    }

    @Test
    void 기본_범위는_최근_4주_판매_중인_앨범과_EP이고_싱글과_미래_발매는_빠진다() throws Exception {
        saveAlbum("4주 경계", today.minusDays(28), RecordType.ALBUM, "Rock");
        saveAlbum("오늘 발매", today, RecordType.EP, "Rock");
        saveAlbum("너무 지난 앨범", today.minusDays(29), RecordType.ALBUM, "Rock");
        saveAlbum("예약 앨범", today.plusDays(1), RecordType.ALBUM, "Rock");
        saveAlbum("싱글", today.minusDays(2), RecordType.SINGLE, "Rock");
        Album removed = saveAlbum("내려간 앨범", today.minusDays(2), RecordType.ALBUM, "Rock");
        jdbcTemplate.update("update albums set catalog_status = ? where id = ?", CatalogStatus.REMOVED.name(),
                removed.getId());

        JsonNode albums = newReleases();
        cacheManager.getCache(CacheConfig.NEW_RELEASES).clear();
        JsonNode all = newReleases("type", "all");

        assertThat(titles(albums)).containsExactlyInAnyOrder("4주 경계", "오늘 발매");
        assertThat(titles(all)).containsExactlyInAnyOrder("4주 경계", "오늘 발매", "싱글");
        assertThat(all.get("type").asText()).isEqualTo("all");
    }

    @Test
    void 최신순은_발매일_다음_KR_차트_순이다() throws Exception {
        Album sameDayCharted = saveAlbum("같은 날 차트", today.minusDays(4), RecordType.ALBUM, "Rock");
        saveAlbum("같은 날 차트 밖", today.minusDays(4), RecordType.ALBUM, "Rock");
        saveAlbum("어제 싱글", today.minusDays(1), RecordType.SINGLE, "Rock");
        Album reacted = saveAlbum("반응 많은 옛 앨범", today.minusDays(15), RecordType.ALBUM, "Rock");
        reviewAlbum(saveUser(), reacted, today.atTime(8, 0));
        chart("KR", 40, sameDayCharted);

        JsonNode body = newReleases("sort", "latest", "type", "all");

        assertThat(titles(body)).containsExactly("어제 싱글", "같은 날 차트", "같은 날 차트 밖", "반응 많은 옛 앨범");
        assertThat(body.get("sort").asText()).isEqualTo("latest");
    }

    @Test
    void 제목_가수_발매일이_같은_다른_판은_앞선_하나만_나온다() throws Exception {
        saveAlbum("NITROUS", today.minusDays(2), RecordType.ALBUM, "Hip-Hop/Rap");
        Album charted = saveAlbum("Nitrous", today.minusDays(2), RecordType.ALBUM, "Hip-Hop/Rap");
        saveAlbum("NITROUS", today.minusDays(9), RecordType.ALBUM, "Hip-Hop/Rap");
        chart("KR", 3, charted);

        JsonNode body = newReleases();

        assertThat(titles(body)).containsExactly("Nitrous", "NITROUS");
        assertThat(body.get("totalElements").asInt()).isEqualTo(2);
    }

    @Test
    void 장르로_거르고_페이지를_나눈다() throws Exception {
        saveAlbum("케이팝 1", today.minusDays(1), RecordType.ALBUM, "K-Pop");
        saveAlbum("케이팝 2", today.minusDays(2), RecordType.ALBUM, "케이팝");
        saveAlbum("케이팝 3", today.minusDays(3), RecordType.ALBUM, "K-Pop");
        saveAlbum("록", today.minusDays(1), RecordType.ALBUM, "Rock");

        JsonNode body = newReleases("sort", "latest", "genre", "KPOP", "page", "1", "size", "2");

        assertThat(titles(body)).containsExactly("케이팝 3");
        assertThat(body.get("page").asInt()).isEqualTo(1);
        assertThat(body.get("size").asInt()).isEqualTo(2);
        assertThat(body.get("totalElements").asLong()).isEqualTo(3);
        assertThat(body.get("totalPages").asInt()).isEqualTo(2);
    }

    @Test
    void 발매_정보는_캐시에서_최대_10분_늦게_반영된다() throws Exception {
        saveAlbum("먼저 있던 앨범", today.minusDays(1), RecordType.ALBUM, "Rock");
        assertThat(titles(newReleases())).containsExactly("먼저 있던 앨범");

        saveAlbum("나중에 들어온 앨범", today, RecordType.ALBUM, "Rock");

        assertThat(titles(newReleases())).containsExactly("먼저 있던 앨범");
        cacheManager.getCache(CacheConfig.NEW_RELEASES).clear();
        assertThat(titles(newReleases())).containsExactlyInAnyOrder("먼저 있던 앨범", "나중에 들어온 앨범");
    }

    @Test
    void 잘못된_정렬_종류_장르는_400이다() throws Exception {
        mockMvc.perform(get("/api/albums/new-releases").param("sort", "rating"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
        mockMvc.perform(get("/api/albums/new-releases").param("type", "single"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
        mockMvc.perform(get("/api/albums/new-releases").param("genre", "NOPE"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    private JsonNode newReleases(String... params) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/albums/new-releases");
        for (int i = 0; i < params.length; i += 2) {
            request.param(params[i], params[i + 1]);
        }
        String json = mockMvc.perform(request).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(json);
    }

    private List<String> titles(JsonNode body) {
        List<String> titles = new ArrayList<>();
        body.get("items").forEach(item -> titles.add(item.get("title").asText()));
        return titles;
    }

    private Album saveAlbum(String title, LocalDate releaseDate, RecordType recordType, String genre) {
        long collectionId = IDS.incrementAndGet();
        collectionIds.add(collectionId);
        Album album = new Album();
        album.setItunesCollectionId(collectionId);
        album.setTitle(title);
        album.setArtist("가수");
        album.setImageUrl("https://example.com/art.jpg");
        album.setGenre(genre);
        album.setReleaseYear(releaseDate.getYear());
        album.setReleaseDate(releaseDate);
        album.setRecordType(recordType);
        return albumRepository.saveAndFlush(album);
    }

    private Song saveTrack(Album album) {
        long trackId = IDS.incrementAndGet();
        trackIds.add(trackId);
        ItunesResultDto track = new ItunesResultDto();
        track.setTrackId(trackId);
        track.setTrackName("수록곡");
        track.setArtistName(album.getArtist());
        track.setCollectionId(album.getItunesCollectionId());
        return songRepository.saveAndFlush(track.toSong());
    }

    private long saveUser() {
        Long id = jdbcTemplate.queryForObject(
                "insert into users (username, password, created_at, signup_method) values (?, 'x', now(), 'PASSWORD') "
                        + "returning id", Long.class, "nr-" + IDS.incrementAndGet());
        userIds.add(id);
        return id;
    }

    private void reviewAlbum(long userId, Album album, LocalDateTime createdAt) {
        jdbcTemplate.update("insert into reviews (user_id, album_id, rating_half, created_at, like_count) "
                + "values (?, ?, 8, ?, 0)", userId, album.getId(), Timestamp.valueOf(createdAt));
    }

    private void reviewSong(long userId, Song song, LocalDateTime createdAt) {
        jdbcTemplate.update("insert into reviews (user_id, song_id, rating_half, created_at, like_count) "
                + "values (?, ?, 8, ?, 0)", userId, song.getId(), Timestamp.valueOf(createdAt));
    }

    private void chart(String country, int rank, Album album) {
        jdbcTemplate.update("insert into chart_entries (country, chart_type, rank, itunes_collection_id, title, "
                + "fetched_at) values (?, 'ALBUMS', ?, ?, ?, now())", country, rank, album.getItunesCollectionId(),
                album.getTitle());
    }
}
