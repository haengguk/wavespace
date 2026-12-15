package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ListenedReview;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.RankingFixture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 평가(별점 포함 전체 행)와 리뷰(제목·본문 중 하나라도 글이 있는 행)의 구분. 공백뿐인 제목은 저장 시 정리되므로 SQL로 직접 넣음
@PostgreSqlIntegrationTest
class WrittenReviewApiIntegrationTests {

    // 둘러보기 연도 조건으로 이 클래스의 곡만 보도록 다른 테스트가 쓰지 않는 발매 연도
    private static final int RELEASE_YEAR = 1927;
    private static final LocalDateTime BASE = LocalDateTime.of(2026, 1, 1, 9, 0);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private ReviewRepository reviewRepository;

    private RankingFixture fixture;

    @BeforeEach
    void setUp() {
        fixture = new RankingFixture(userRepository, songRepository, albumRepository, reviewRepository,
                artistRepository);
    }

    @AfterEach
    void tearDown() {
        fixture.cleanUp();
    }

    @Test
    void 곡_평점_요약은_별점만_남긴_평가까지_세고_글_있는_리뷰_수를_따로_준다() throws Exception {
        Song song = song();
        mixed(fixture.rate(song, fixture.users(5), 4.0, 4.0, 3.0, 4.0, 4.0));
        Review deleted = fixture.rate(song, fixture.users(1), 5.0).get(0);
        // 엔티티 저장이 SQL로 넣은 글을 덮어쓰지 않도록 삭제 표시 뒤에 글 기록
        fixture.markDeleted(deleted);
        write(deleted, "지운 리뷰", "본문", 5);

        JsonNode summary = json(get("/api/songs/{id}/ratings", song.getId()));

        assertThat(summary.get("reviewCount").asLong()).isEqualTo(5);
        assertThat(summary.get("writtenReviewCount").asLong()).isEqualTo(2);
    }

    @Test
    void 앨범_평점_요약도_글_있는_리뷰_수를_따로_주고_앨범이_없으면_0이다() throws Exception {
        Album album = fixture.album(RELEASE_YEAR, "Rock", CatalogStatus.ACTIVE);
        mixed(fixture.rate(album, fixture.users(5), 4.0, 4.0, 3.0, 4.0, 4.0));

        JsonNode summary = json(get("/api/albums/{id}/ratings", album.getItunesCollectionId()));
        JsonNode unknown = json(get("/api/albums/{id}/ratings", -album.getItunesCollectionId()));

        assertThat(summary.get("reviewCount").asLong()).isEqualTo(5);
        assertThat(summary.get("writtenReviewCount").asLong()).isEqualTo(2);
        assertThat(unknown.get("reviewCount").asLong()).isZero();
        assertThat(unknown.get("writtenReviewCount").asLong()).isZero();
    }

    @Test
    void 아티스트_평점_요약도_글_있는_리뷰_수를_따로_주고_아티스트가_없으면_0이다() throws Exception {
        Artist artist = fixture.artist("글 리뷰 가수");
        mixed(fixture.rate(artist, fixture.users(5), 4.0, 4.0, 3.0, 4.0, 4.0));

        JsonNode summary = json(get("/api/artists/{name}/ratings", artist.getName())
                .param("artistId", String.valueOf(artist.getItunesArtistId())));
        JsonNode unknown = json(get("/api/artists/{name}/ratings", "없는 가수")
                .param("artistId", String.valueOf(-artist.getItunesArtistId())));

        assertThat(summary.get("reviewCount").asLong()).isEqualTo(5);
        assertThat(summary.get("writtenReviewCount").asLong()).isEqualTo(2);
        assertThat(unknown.get("writtenReviewCount").asLong()).isZero();
    }

    @Test
    void 프로필은_곡_앨범_아티스트_평가를_모두_세고_글_있는_리뷰_수를_따로_준다() throws Exception {
        History history = history();

        JsonNode profile = json(get("/api/users/{id}", history.user().getId()));

        assertThat(profile.get("reviewCount").asLong()).isEqualTo(5);
        assertThat(profile.get("writtenReviewCount").asLong()).isEqualTo(2);
    }

    @Test
    void 곡_리뷰_목록은_기본이_전체이고_hasText면_별점_조건과_정렬을_지킨_채_글_있는_리뷰만_준다() throws Exception {
        Song song = song();
        Mixed rows = mixed(fixture.rate(song, fixture.users(5), 4.0, 4.0, 3.0, 4.0, 4.0));
        String songId = String.valueOf(song.getId());

        assertThat(ids(get("/api/reviews").param("songId", songId))).containsExactly(id(rows.blankBoth()),
                id(rows.blankComment()), id(rows.commentOnly()), id(rows.headlineOnly()), id(rows.ratingOnly()));
        assertThat(ids(get("/api/reviews").param("songId", songId).param("hasText", "false")))
                .hasSize(5);
        assertThat(ids(get("/api/reviews").param("songId", songId).param("hasText", "true")))
                .containsExactly(id(rows.commentOnly()), id(rows.headlineOnly()));
        assertThat(ids(get("/api/reviews").param("songId", songId).param("rating", "4").param("hasText", "true")))
                .containsExactly(id(rows.headlineOnly()));
        assertThat(ids(get("/api/reviews").param("songId", songId).param("rating", "4")))
                .containsExactly(id(rows.blankBoth()), id(rows.blankComment()), id(rows.headlineOnly()),
                        id(rows.ratingOnly()));

        JsonNode first = json(get("/api/reviews").param("songId", songId).param("hasText", "true")
                .param("size", "1"));
        JsonNode second = json(get("/api/reviews").param("songId", songId).param("hasText", "true")
                .param("size", "1").param("page", "1"));
        assertThat(idsOf(first)).containsExactly(id(rows.commentOnly()));
        assertThat(first.get("last").asBoolean()).isFalse();
        assertThat(idsOf(second)).containsExactly(id(rows.headlineOnly()));
        assertThat(second.get("last").asBoolean()).isTrue();
    }

    @Test
    void 앨범_리뷰_목록은_hasText면_글_있는_리뷰만_세고_페이지를_나눈다() throws Exception {
        Album album = fixture.album(RELEASE_YEAR, "Rock", CatalogStatus.ACTIVE);
        Mixed rows = mixed(fixture.rate(album, fixture.users(5), 4.0, 4.0, 3.0, 4.0, 4.0));
        String path = "/api/albums/" + album.getItunesCollectionId() + "/reviews";

        JsonNode all = json(get(path));
        assertThat(all.get("totalElements").asLong()).isEqualTo(5);
        assertThat(idsOf(all)).contains(id(rows.ratingOnly()));

        JsonNode written = json(get(path).param("hasText", "true"));
        assertThat(written.get("totalElements").asLong()).isEqualTo(2);
        assertThat(idsOf(written)).containsExactly(id(rows.commentOnly()), id(rows.headlineOnly()));

        JsonNode secondPage = json(get(path).param("hasText", "true").param("size", "1").param("page", "1"));
        assertThat(secondPage.get("totalElements").asLong()).isEqualTo(2);
        assertThat(secondPage.get("totalPages").asInt()).isEqualTo(2);
        assertThat(idsOf(secondPage)).containsExactly(id(rows.headlineOnly()));

        JsonNode fourStars = json(get(path).param("hasText", "true").param("rating", "4"));
        assertThat(fourStars.get("totalElements").asLong()).isEqualTo(1);
        assertThat(idsOf(fourStars)).containsExactly(id(rows.headlineOnly()));
    }

    @Test
    void 아티스트_리뷰_목록은_기본부터_글_있는_리뷰만이고_제목만_있어도_나온다() throws Exception {
        Artist artist = fixture.artist("목록 가수");
        Mixed rows = mixed(fixture.rate(artist, fixture.users(5), 4.0, 4.0, 3.0, 4.0, 4.0));
        String artistId = String.valueOf(artist.getItunesArtistId());

        JsonNode byDefault = json(get("/api/artists/{name}/reviews", artist.getName()).param("artistId", artistId)
                .param("sort", "recent"));
        JsonNode withText = json(get("/api/artists/{name}/reviews", artist.getName()).param("artistId", artistId)
                .param("sort", "recent").param("hasText", "true"));

        assertThat(byDefault.get("totalElements").asLong()).isEqualTo(2);
        assertThat(idsOf(byDefault)).containsExactly(id(rows.commentOnly()), id(rows.headlineOnly()));
        assertThat(idsOf(withText)).isEqualTo(idsOf(byDefault));
    }

    @Test
    void 사용자_평가_기록은_기본이_별점만_평가까지_전부이고_hasText면_종류_정렬을_지킨_채_글_있는_리뷰만_준다()
            throws Exception {
        History history = history();
        String path = "/api/users/" + history.user().getId() + "/reviews";

        JsonNode all = json(get(path));
        assertThat(all.get("totalElements").asLong()).isEqualTo(5);
        assertThat(idsOf(all)).contains(id(history.ratingOnly()));

        JsonNode written = json(get(path).param("hasText", "true"));
        assertThat(written.get("totalElements").asLong()).isEqualTo(2);
        assertThat(idsOf(written)).containsExactlyInAnyOrder(id(history.commentOnlySong()),
                id(history.headlineOnlyAlbum()));

        assertThat(ids(get(path).param("hasText", "true").param("sort", "ratingHalf,desc")))
                .containsExactly(id(history.headlineOnlyAlbum()), id(history.commentOnlySong()));
        assertThat(ids(get(path).param("hasText", "true").param("sort", "ratingHalf,asc")))
                .containsExactly(id(history.commentOnlySong()), id(history.headlineOnlyAlbum()));

        JsonNode secondPage = json(get(path).param("hasText", "true").param("size", "1").param("page", "1")
                .param("sort", "ratingHalf,desc"));
        assertThat(secondPage.get("totalElements").asLong()).isEqualTo(2);
        assertThat(idsOf(secondPage)).containsExactly(id(history.commentOnlySong()));

        assertThat(ids(get(path).param("type", "SONG").param("hasText", "true")))
                .containsExactly(id(history.commentOnlySong()));
        assertThat(ids(get(path).param("type", "ALBUM").param("hasText", "true")))
                .containsExactly(id(history.headlineOnlyAlbum()));
        assertThat(ids(get(path).param("type", "ARTIST").param("hasText", "true"))).isEmpty();
        assertThat(ids(get(path).param("type", "ARTIST"))).containsExactly(id(history.blankArtist()));
    }

    @Test
    void 내_리뷰_목록도_기본은_전체이고_hasText면_글_있는_리뷰만_준다() throws Exception {
        History history = history();
        String token = jwtUtil.createJwtToken(history.user().getId());

        JsonNode all = json(get("/api/users/me/reviews").header("Authorization", "Bearer " + token));
        JsonNode written = json(get("/api/users/me/reviews").param("hasText", "true")
                .header("Authorization", "Bearer " + token));

        assertThat(all).hasSize(5);
        List<Long> writtenIds = new ArrayList<>();
        written.forEach(item -> writtenIds.add(item.get("id").asLong()));
        // 최신순
        assertThat(writtenIds).containsExactly(id(history.headlineOnlyAlbum()), id(history.commentOnlySong()));
    }

    @Test
    void 둘러보기와_전체_리뷰_목록은_제목만_있는_리뷰도_글_있는_리뷰로_본다() throws Exception {
        Mixed rows = mixed(fixture.rate(song(), fixture.users(5), 4.0, 4.0, 3.0, 4.0, 4.0));

        assertThat(ids(get("/api/reviews").param("order", "latest").param("year", String.valueOf(RELEASE_YEAR))
                .param("size", "50")))
                .containsExactly(id(rows.commentOnly()), id(rows.headlineOnly()));

        List<Long> recent = ids(get("/api/reviews").param("size", "100").param("sort", "id,desc"));
        assertThat(recent).contains(id(rows.headlineOnly()), id(rows.commentOnly()));
        assertThat(recent).doesNotContain(id(rows.ratingOnly()), id(rows.blankComment()), id(rows.blankBoth()));
    }

    @Test
    void 다이어리의_글_있음_표시도_제목이나_본문_기준이다() {
        Song song = song();
        List<User> users = fixture.users(1);
        Review headlineOnly = fixture.rate(song, users, 4.0).get(0);
        write(headlineOnly, "한 줄 평", null, 0);
        Song blankSong = song();
        Review blank = fixture.rate(blankSong, users, 4.0).get(0);
        write(blank, "  ", "  ", 1);

        Map<Long, Boolean> hasText = reviewRepository
                .findListenedBySongIds(users.get(0).getId(), List.of(song.getId(), blankSong.getId())).stream()
                .collect(Collectors.toMap(ListenedReview::reviewId, ListenedReview::hasText));

        assertThat(hasText).containsEntry(headlineOnly.getId(), true).containsEntry(blank.getId(), false);
    }

    // 한 사용자가 곡 3개·앨범·아티스트에 남긴 평가. 글 있는 것은 곡 본문(2.0점)과 앨범 제목(4.5점), 작성 순서도 이 순
    private History history() {
        User user = fixture.users(1).get(0);
        List<User> one = List.of(user);
        Review ratingOnly = fixture.rate(song(), one, 3.0).get(0);
        Review commentOnlySong = fixture.rate(song(), one, 2.0).get(0);
        Review blankSong = fixture.rate(song(), one, 3.5).get(0);
        Review headlineOnlyAlbum = fixture.rate(fixture.album(RELEASE_YEAR, "Rock", CatalogStatus.ACTIVE), one, 4.5)
                .get(0);
        Review blankArtist = fixture.rate(fixture.artist("기록 가수"), one, 1.0).get(0);
        write(ratingOnly, null, null, 0);
        write(commentOnlySong, null, "본문만 있음", 1);
        write(blankSong, null, "   ", 2);
        write(headlineOnlyAlbum, "한 줄 평", null, 3);
        write(blankArtist, "  ", "  ", 4);
        return new History(user, ratingOnly, commentOnlySong, headlineOnlyAlbum, blankArtist);
    }

    // 별점만, 제목만, 본문만, 공백 본문, 공백 제목·본문 순으로 1분 간격 작성
    private Mixed mixed(List<Review> five) {
        write(five.get(0), null, null, 0);
        write(five.get(1), "한 줄 평", null, 1);
        write(five.get(2), null, "본문만 있음", 2);
        write(five.get(3), null, "   ", 3);
        write(five.get(4), "  ", "  ", 4);
        return new Mixed(five.get(0), five.get(1), five.get(2), five.get(3), five.get(4));
    }

    private void write(Review review, String headline, String comment, int minute) {
        jdbcTemplate.update("UPDATE reviews SET headline = ?, comment = ?, created_at = ? WHERE id = ?",
                headline, comment, BASE.plusMinutes(minute), review.getId());
    }

    private Song song() {
        return fixture.song("글 리뷰 곡", "가수", RELEASE_YEAR, "Rock", CatalogStatus.ACTIVE);
    }

    private List<Long> ids(MockHttpServletRequestBuilder request) throws Exception {
        return idsOf(json(request));
    }

    private static List<Long> idsOf(JsonNode page) {
        List<Long> ids = new ArrayList<>();
        page.get("content").forEach(item -> ids.add(item.get("id").asLong()));
        return ids;
    }

    private JsonNode json(MockHttpServletRequestBuilder request) throws Exception {
        String body = mockMvc.perform(request).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString();
        return objectMapper.readTree(body);
    }

    private static long id(Review review) {
        return review.getId();
    }

    private record Mixed(Review ratingOnly, Review headlineOnly, Review commentOnly, Review blankComment,
            Review blankBoth) {
    }

    private record History(User user, Review ratingOnly, Review commentOnlySong, Review headlineOnlyAlbum,
            Review blankArtist) {
    }
}
