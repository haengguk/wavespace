package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 취향 일치의 모으기·제외·경계값을 실제 PostgreSQL에서 확인. 별점은 반 단위(8 = 4.0점)로 넣음
@PostgreSqlIntegrationTest
class TasteMatchApiIntegrationTests {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 290);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private NamedParameterJdbcTemplate jdbc;
    @Autowired
    private TransactionTemplate transactionTemplate;

    private final List<Long> userIds = new ArrayList<>();
    private final List<Long> itunesArtistIds = new ArrayList<>();
    private final List<Long> songIds = new ArrayList<>();
    private final List<Long> albumIds = new ArrayList<>();

    @AfterEach
    void tearDown() {
        Map<String, Object> params = Map.of("users", orNone(userIds), "artists", orNone(itunesArtistIds),
                "songs", orNone(songIds), "albums", orNone(albumIds));
        jdbc.update("DELETE FROM reviews WHERE user_id IN (:users)", params);
        jdbc.update("DELETE FROM songs WHERE id IN (:songs)", params);
        jdbc.update("DELETE FROM albums WHERE id IN (:albums)", params);
        jdbc.update("DELETE FROM artists WHERE itunes_artist_id IN (:artists)", params);
        jdbc.update("DELETE FROM users WHERE id IN (:users)", params);
    }

    @Test
    void 같은_아티스트의_곡_앨범_아티스트_리뷰는_평균_한_점수로_비교한다() throws Exception {
        User me = user("taste-me");
        User other = user("taste-other");
        long mixed = itunesArtistId();
        reviewSong(me, song(mixed), 10);
        reviewAlbum(me, album(mixed, "가수 " + mixed), 6);
        reviewArtist(me, artist(mixed, "가수 " + mixed), 8);
        reviewSong(other, song(mixed), 8);
        shareArtists(me, 7, other, 7, 4);

        JsonNode body = match(me, other);

        // 따로 셌다면 겹침 7팀에 별점 차가 생김
        assertThat(body.get("status").asText()).isEqualTo("READY");
        assertThat(body.get("overlapCount").asInt()).isEqualTo(5);
        assertThat(body.get("matchPercent").asInt()).isEqualTo(100);
        assertThat(body.get("averageGap").decimalValue()).isEqualByComparingTo("0");
    }

    @Test
    void 겹침이_4팀이면_퍼센트_없이_팀_수만_주고_5팀부터_값을_준다() throws Exception {
        User me = user("taste-me");
        User other = user("taste-other");
        shareArtists(me, 8, other, 8, 4);

        JsonNode notEnough = match(me, other);
        assertThat(notEnough.get("status").asText()).isEqualTo("NOT_ENOUGH");
        assertThat(notEnough.get("overlapCount").asInt()).isEqualTo(4);
        assertThat(notEnough.get("minOverlap").asInt()).isEqualTo(5);
        assertThat(notEnough.get("matchPercent").isNull()).isTrue();
        assertThat(notEnough.get("averageGap").isNull()).isTrue();
        assertThat(notEnough.get("sharedFavorites")).isEmpty();

        shareArtists(me, 8, other, 8, 1);

        JsonNode ready = match(me, other);
        assertThat(ready.get("status").asText()).isEqualTo("READY");
        assertThat(ready.get("overlapCount").asInt()).isEqualTo(5);
        assertThat(ready.get("matchPercent").asInt()).isEqualTo(100);
    }

    @Test
    void 별점_차_평균을_퍼센트로_바꾸고_2_5점_이상은_0퍼센트다() throws Exception {
        User me = user("taste-me");
        User close = user("taste-close");
        User far = user("taste-far");
        // 모든 아티스트에서 0.5점 차
        shareArtists(me, 8, close, 7, 5);
        // 2.5점 차 3팀, 3.5점 차 2팀 → 평균 2.9점
        List<Long> shared = shareArtists(me, 9, far, 4, 3);
        for (long itunesArtistId : shareArtists(me, 9, far, 2, 2)) {
            shared.add(itunesArtistId);
        }

        JsonNode closeBody = match(me, close);
        assertThat(closeBody.get("matchPercent").asInt()).isEqualTo(80);
        assertThat(closeBody.get("averageGap").decimalValue()).isEqualByComparingTo("0.5");

        JsonNode farBody = match(me, far);
        assertThat(farBody.get("overlapCount").asInt()).isEqualTo(shared.size());
        assertThat(farBody.get("matchPercent").asInt()).isZero();
        assertThat(farBody.get("averageGap").decimalValue()).isEqualByComparingTo("2.9");
    }

    @Test
    void 아티스트_ID_없는_곡_삭제한_리뷰_Various_Artists는_세지_않는다() throws Exception {
        User me = user("taste-me");
        User other = user("taste-other");
        List<Long> shared = shareArtists(me, 8, other, 8, 5);
        // 겹친 아티스트의 지운 리뷰는 점수에도 섞이지 않음
        long deletedSong = song(shared.get(0));
        reviewSong(me, deletedSong, 1);
        deleteReview(me, deletedSong);

        long noArtistSong = songWithoutArtist();
        reviewSong(me, noArtistSong, 8);
        reviewSong(other, noArtistSong, 8);

        long hidden = itunesArtistId();
        long hiddenSong = song(hidden);
        reviewSong(me, hiddenSong, 8);
        reviewSong(other, hiddenSong, 8);
        deleteReview(other, hiddenSong);

        long various = itunesArtistId();
        long compilation = album(various, "Various Artists");
        reviewAlbum(me, compilation, 8);
        reviewAlbum(other, compilation, 8);

        JsonNode body = match(me, other);

        assertThat(body.get("overlapCount").asInt()).isEqualTo(5);
        assertThat(body.get("matchPercent").asInt()).isEqualTo(100);
    }

    @Test
    void 둘_다_4점_이상인_아티스트를_두_점수_합이_큰_순으로_3팀까지_준다() throws Exception {
        User me = user("taste-me");
        User other = user("taste-other");
        long top = shareArtist(me, 10, other, 10);
        artist(top, "아티스트 화면 이름");
        long third = shareArtist(me, 9, other, 8);
        long second = shareArtist(me, 8, other, 10);
        shareArtist(me, 8, other, 8);
        // 한 사람이 4.0점 미만이면 합이 커도 빠짐
        shareArtist(me, 10, other, 7);
        shareArtist(me, 4, other, 4);

        jdbc.update("UPDATE artists SET image_status = 'FOUND', image_file = 'Top artist.jpg' WHERE itunes_artist_id = :id",
                Map.of("id", top));

        JsonNode favorites = match(me, other).get("sharedFavorites");

        assertThat(favorites).hasSize(3);
        assertThat(favorites.get(0).get("itunesArtistId").asLong()).isEqualTo(top);
        assertThat(favorites.get(0).get("name").asText()).isEqualTo("아티스트 화면 이름");
        assertThat(favorites.get(0).get("image").get("fileName").asText()).isEqualTo("Top artist.jpg");
        assertThat(favorites.get(1).get("itunesArtistId").asLong()).isEqualTo(second);
        assertThat(favorites.get(1).get("name").asText()).isEqualTo("가수 " + second);
        assertThat(favorites.get(1).get("image").isNull()).isTrue();
        assertThat(favorites.get(2).get("itunesArtistId").asLong()).isEqualTo(third);
    }

    @Test
    void 자기_자신이거나_겹침이_없으면_NONE이다() throws Exception {
        User me = user("taste-me");
        User stranger = user("taste-stranger");
        reviewSong(me, song(itunesArtistId()), 8);
        reviewSong(stranger, song(itunesArtistId()), 8);

        JsonNode self = match(me, me);
        assertThat(self.get("status").asText()).isEqualTo("NONE");
        assertThat(self.get("overlapCount").asInt()).isZero();

        JsonNode none = match(me, stranger);
        assertThat(none.get("status").asText()).isEqualTo("NONE");
        assertThat(none.get("matchPercent").isNull()).isTrue();
    }

    @Test
    void 없거나_탈퇴한_사용자는_404이고_비로그인은_401이다() throws Exception {
        User me = user("taste-me");
        User leaving = user("taste-leaving");
        shareArtists(me, 8, leaving, 8, 5);
        transactionTemplate.executeWithoutResult(status ->
                userRepository.findById(leaving.getId()).orElseThrow().withdraw("unusable"));

        mockMvc.perform(get("/api/users/" + leaving.getId() + "/taste-match")
                        .header("Authorization", bearer(me)))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/users/" + Long.MAX_VALUE + "/taste-match")
                        .header("Authorization", bearer(me)))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/users/" + me.getId() + "/taste-match"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    private JsonNode match(User viewer, User target) throws Exception {
        String body = mockMvc.perform(get("/api/users/" + target.getId() + "/taste-match")
                        .header("Authorization", bearer(viewer)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }

    // 두 사람이 모두 평가한 새 아티스트를 count팀 만들고 iTunes 아티스트 ID를 돌려줌
    private List<Long> shareArtists(User first, int firstHalf, User second, int secondHalf, int count) {
        List<Long> ids = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            ids.add(shareArtist(first, firstHalf, second, secondHalf));
        }
        return ids;
    }

    private long shareArtist(User first, int firstHalf, User second, int secondHalf) {
        long itunesArtistId = itunesArtistId();
        long songId = song(itunesArtistId);
        reviewSong(first, songId, firstHalf);
        reviewSong(second, songId, secondHalf);
        return itunesArtistId;
    }

    private User user(String prefix) {
        User user = userRepository.save(new User(prefix + "-" + IDS.incrementAndGet(), "encoded"));
        userIds.add(user.getId());
        return user;
    }

    private long itunesArtistId() {
        long id = IDS.incrementAndGet();
        itunesArtistIds.add(id);
        return id;
    }

    private long artist(long itunesArtistId, String name) {
        return jdbc.queryForObject("INSERT INTO artists (itunes_artist_id, name) VALUES (:id, :name) RETURNING id",
                Map.of("id", itunesArtistId, "name", name), Long.class);
    }

    private long song(long itunesArtistId) {
        long id = jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count, genre)
                VALUES (:trackId, '곡', :artist, :artistId, 2020, 0, 0, 0, 'Alternative') RETURNING id
                """, Map.of("trackId", IDS.incrementAndGet(), "artist", "가수 " + itunesArtistId,
                "artistId", itunesArtistId), Long.class);
        songIds.add(id);
        return id;
    }

    private long songWithoutArtist() {
        long id = jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, release_year, like_count, average_rating,
                                   review_count, genre)
                VALUES (:trackId, '예전 곡', '예전 가수', 2010, 0, 0, 0, 'Alternative') RETURNING id
                """, Map.of("trackId", IDS.incrementAndGet()), Long.class);
        songIds.add(id);
        return id;
    }

    private long album(long itunesArtistId, String artistName) {
        long id = jdbc.queryForObject("""
                INSERT INTO albums (itunes_collection_id, title, artist, itunes_artist_id, created_at)
                VALUES (:collectionId, '앨범', :artist, :artistId, LOCALTIMESTAMP) RETURNING id
                """, Map.of("collectionId", IDS.incrementAndGet(), "artist", artistName,
                "artistId", itunesArtistId), Long.class);
        albumIds.add(id);
        return id;
    }

    private void reviewSong(User user, long songId, int ratingHalf) {
        review(user, "song_id", songId, ratingHalf);
    }

    private void reviewAlbum(User user, long albumId, int ratingHalf) {
        review(user, "album_id", albumId, ratingHalf);
    }

    private void reviewArtist(User user, long artistId, int ratingHalf) {
        review(user, "artist_id", artistId, ratingHalf);
    }

    private void review(User user, String targetColumn, long targetId, int ratingHalf) {
        jdbc.update("INSERT INTO reviews (user_id, " + targetColumn + ", rating_half, created_at, like_count)"
                        + " VALUES (:userId, :targetId, :ratingHalf, LOCALTIMESTAMP, 0)",
                Map.of("userId", user.getId(), "targetId", targetId, "ratingHalf", ratingHalf));
    }

    // 작성자 삭제와 신고 숨김 모두 deleted_at만 채움
    private void deleteReview(User user, long songId) {
        jdbc.update("UPDATE reviews SET deleted_at = LOCALTIMESTAMP WHERE user_id = :userId AND song_id = :songId",
                Map.of("userId", user.getId(), "songId", songId));
    }

    private String bearer(User user) {
        return "Bearer " + jwtUtil.createJwtToken(user.getId());
    }

    private static List<Long> orNone(List<Long> ids) {
        return ids.isEmpty() ? List.of(-1L) : ids;
    }
}
