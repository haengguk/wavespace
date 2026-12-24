package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.SongVersionFixture;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class SongPopularApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());
    // 다른 테스트의 곡보다 항상 앞서도록 큰 리뷰 수를 쓴다.
    private static final long BASE_REVIEW_COUNT = 1_000_000L;
    // 순위만 견주도록 평가를 똑같이 맞춘 곡의 리뷰 수
    private static final long TIED_REVIEW_COUNT = BASE_REVIEW_COUNT + 100_000;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void 고른_장르의_곡을_리뷰_수_평균_평점_순으로_돌려주고_장르_표기의_대소문자를_구분하지_않는다() throws Exception {
        Song third = saveSong("CLASSICAL", BASE_REVIEW_COUNT, 4.0);
        Song first = saveSong("Classical", BASE_REVIEW_COUNT + 10, 3.0);
        Song second = saveSong("클래식", BASE_REVIEW_COUNT + 10, 2.0);
        saveSong("Rock", BASE_REVIEW_COUNT + 100, 5.0);
        saveFiller(5);

        List<Long> ids = popularIds("genres=CLASSICAL&size=3");

        assertThat(ids).containsExactly(first.getId(), second.getId(), third.getId());
    }

    @Test
    void 여러_장르를_합쳐_거르고_첫_페이지가_모자라면_전체_인기_곡으로_중복_없이_채운다() throws Exception {
        Song jazz = saveSong("Jazz", BASE_REVIEW_COUNT + 50, 4.5);
        Song ballad = saveSong("발라드", BASE_REVIEW_COUNT + 40, 4.5);
        saveFiller(4);

        List<Long> ids = popularIds("genres=JAZZ,BALLAD&size=5");

        assertThat(ids).hasSize(5).doesNotHaveDuplicates();
        assertThat(ids.subList(0, 2)).containsExactly(jazz.getId(), ballad.getId());
    }

    @Test
    void 장르를_고르지_않으면_전체_인기_곡을_돌려준다() throws Exception {
        Song top = saveSong("Folk", BASE_REVIEW_COUNT + 1_000, 5.0);

        List<Long> ids = popularIds("size=3");

        assertThat(ids.get(0)).isEqualTo(top.getId());
    }

    @Test
    void 둘째_페이지부터는_채우지_않는다() throws Exception {
        String genre = "Soundtrack";
        saveSong(genre, BASE_REVIEW_COUNT, 3.0);
        saveFiller(3);

        mockMvc.perform(get("/api/songs/popular?genres=SOUNDTRACK&size=5&page=1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(0));
    }

    @Test
    void 알_수_없는_장르_코드는_400이고_크기는_50으로_제한된다() throws Exception {
        mockMvc.perform(get("/api/songs/popular?genres=UNKNOWN"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/songs/popular?size=500"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(lessThanOrEqualTo(50)));
    }

    @Test
    @Transactional
    void 평가가_같으면_두_차트를_번갈아_낸_뒤_장르_인기곡_순이고_새로_저장한_곡은_맨_뒤다() throws Exception {
        clearRanks();
        Song kr2 = saveTied("Jazz");
        Song kr1 = saveTied("Jazz");
        Song us1 = saveTied("Jazz");
        Song both = saveTied("Jazz");
        Song top2 = saveTied("Jazz");
        Song top1 = saveTied("Jazz");
        chart("KR", 2, kr2);
        chart("KR", 1, kr1);
        chart("KR", 90, both);
        chart("US", 1, us1);
        chart("US", 2, both);
        genreTop("JAZZ", 2, top2);
        genreTop("JAZZ", 1, top1);
        // 두 차트에 다 있는 곡은 한국 차트로 한 번만
        Long[] expected = {kr1.getId(), us1.getId(), kr2.getId(), both.getId(), top1.getId(), top2.getId()};

        Song unranked = saveTied("Jazz");

        assertThat(popularIds("genres=JAZZ&size=6")).containsExactly(expected);
        assertThat(popularIds("size=6")).containsExactly(expected);
        assertThat(popularIds("genres=JAZZ&size=7").get(6)).isEqualTo(unranked.getId());

        saveTied("Jazz");
        assertThat(popularIds("genres=JAZZ&size=6")).containsExactly(expected);
    }

    @Test
    @Transactional
    void 차트_곡은_K팝과_그_밖의_한국_곡과_해외_곡이_번갈아_나온다() throws Exception {
        clearRanks();
        Song pop1 = saveTied("K-Pop");
        Song pop2 = saveTied("케이팝");
        Song pop3 = saveTied("J-Pop");
        Song rock = saveTied("Korean Rock");
        Song folk = saveTied("포크");
        Song us1 = saveTied("Country");
        Song us2 = saveTied("K-Pop");
        chart("KR", 1, pop1);
        chart("KR", 2, pop2);
        chart("KR", 3, pop3);
        chart("KR", 40, rock);
        chart("KR", 70, folk);
        chart("US", 1, us1);
        chart("US", 2, us2);

        assertThat(popularIds("size=7")).containsExactly(pop1.getId(), rock.getId(), us1.getId(),
                pop2.getId(), folk.getId(), us2.getId(), pop3.getId());
    }

    @Test
    @Transactional
    void 같은_가수의_둘째_곡은_다른_가수_뒤로_캐럴은_장르_인기곡보다도_뒤로_간다() throws Exception {
        clearRanks();
        Song carol = saveTied("Holiday");
        Song popCarol = saveTied("Pop");
        popCarol.setAlbum("A Very Merry Christmas");
        Song first = saveTied("Rock");
        Song second = saveTied("Rock");
        Song other = saveTied("Rock");
        Song genreTop = saveTied("Rock");
        first.setItunesArtistId(SEQUENCE.incrementAndGet());
        second.setItunesArtistId(first.getItunesArtistId());
        songRepository.flush();
        chart("US", 1, carol);
        chart("US", 2, popCarol);
        chart("US", 3, first);
        chart("US", 4, second);
        chart("US", 5, other);
        genreTop("ROCK", 1, popCarol);
        genreTop("ROCK", 2, genreTop);

        assertThat(popularIds("size=6")).startsWith(first.getId(), other.getId(), second.getId(), genreTop.getId())
                .endsWith(popCarol.getId(), carol.getId());
    }

    @Test
    @Transactional
    void 평가가_더_많은_곡은_차트_곡보다_앞이다() throws Exception {
        clearRanks();
        Song charted = saveTied("Jazz");
        chart("KR", 1, charted);
        Song rated = saveSong("Jazz", TIED_REVIEW_COUNT + 1, 1.0);

        assertThat(popularIds("genres=JAZZ&size=2")).containsExactly(rated.getId(), charted.getId());
    }

    @Test
    @Transactional
    void 한_명만_평가한_곡은_차트_곡보다_뒤고_두_명부터_앞선다() throws Exception {
        clearRanks();
        // 다른 테스트가 남긴 곡과 섞이지 않도록 이 장르를 비움
        jdbc.update("UPDATE songs SET genre = 'ZzFiller' WHERE LOWER(genre) IN ('jazz', '재즈')");
        Song ratedOnce = saveSong("Jazz", 1, 5.0);
        Song charted = saveSong("Jazz", 0, 0.0);
        Song genreTop = saveSong("Jazz", 0, 0.0);
        Song ratedTwice = saveSong("Jazz", 2, 1.0);
        Song unranked = saveSong("Jazz", 0, 0.0);
        chart("KR", 1, charted);
        genreTop("JAZZ", 1, genreTop);

        assertThat(popularIds("genres=JAZZ&size=5")).containsExactly(ratedTwice.getId(), charted.getId(),
                genreTop.getId(), ratedOnce.getId(), unranked.getId());
    }

    @Test
    @Transactional
    void 평가한_곡을_빼거나_모자란_자리를_채울_때도_차트_순이다() throws Exception {
        clearRanks();
        User user = saveUser();
        Song reviewed = saveTied("Classical");
        Song second = saveTied("Classical");
        Song third = saveTied("ZzFiller");
        Song first = saveTied("ZzFiller");
        chart("KR", 1, reviewed);
        chart("KR", 2, first);
        chart("KR", 3, second);
        chart("KR", 4, third);
        saveTied("ZzFiller");
        saveReview(user, reviewed, false);
        jdbc.update("UPDATE songs SET genre = 'ZzFiller' WHERE LOWER(genre) IN ('classical', '클래식') AND id < ?",
                reviewed.getId());

        assertThat(popularIds("size=3&excludeReviewed=true", user))
                .containsExactly(first.getId(), second.getId(), third.getId());
        assertThat(popularIds("genres=CLASSICAL&size=3&excludeReviewed=true", user))
                .containsExactly(second.getId(), first.getId(), third.getId());
        assertThat(popularIds("genres=CLASSICAL&size=4"))
                .containsExactly(reviewed.getId(), second.getId(), first.getId(), third.getId());
    }

    // 다른 테스트가 만든 곡과 섞여도 흔들리지 않도록 순위 대신 포함 여부만 확인한다.
    @Test
    void excludeReviewed를_켜면_로그인_사용자가_평가한_곡을_뺀다() throws Exception {
        User user = saveUser();
        Song reviewed = saveSong("Folk", BASE_REVIEW_COUNT + 500, 5.0);
        Song other = saveSong("Folk", BASE_REVIEW_COUNT + 400, 4.0);
        saveReview(user, reviewed, false);

        assertThat(popularIds("size=50", user)).contains(reviewed.getId(), other.getId());
        assertThat(popularIds("size=50&excludeReviewed=false", user)).contains(reviewed.getId(), other.getId());
        assertThat(popularIds("size=50&excludeReviewed=true", user))
                .contains(other.getId()).doesNotContain(reviewed.getId());
    }

    @Test
    void 비로그인이면_excludeReviewed를_무시한다() throws Exception {
        User user = saveUser();
        Song reviewed = saveSong("Folk", BASE_REVIEW_COUNT + 500, 5.0);
        saveReview(user, reviewed, false);

        assertThat(popularIds("size=50&excludeReviewed=true", null)).contains(reviewed.getId());
    }

    @Test
    void 삭제한_리뷰의_곡은_다시_후보에_포함된다() throws Exception {
        User user = saveUser();
        Song song = saveSong("Folk", BASE_REVIEW_COUNT + 500, 5.0);
        saveReview(user, song, true);

        assertThat(popularIds("size=50&excludeReviewed=true", user)).contains(song.getId());
    }

    @Test
    void 장르를_골라도_평가한_곡은_빠지고_부족한_자리는_다른_곡으로_채운다() throws Exception {
        User user = saveUser();
        Song reviewed = saveSong("Singer/Songwriter", BASE_REVIEW_COUNT + 500, 5.0);
        saveReview(user, reviewed, false);
        saveFiller(4);

        List<Long> ids = popularIds("genres=FOLK&size=3&excludeReviewed=true", user);

        assertThat(ids).hasSize(3).doesNotHaveDuplicates().doesNotContain(reviewed.getId());
    }

    @Test
    @Transactional
    void 같은_곡의_다른_판은_먼저_저장된_판_하나만_나오고_전체_개수도_한_번만_센다() throws Exception {
        clearRanks();
        jdbc.update("UPDATE songs SET genre = 'ZzFiller' WHERE LOWER(genre) IN ('jazz', '재즈')");
        Song first = saveSong("Jazz", 0, 0.0);
        Song second = saveSong("Jazz", 0, 0.0);
        Song other = saveSong("Jazz", 0, 0.0);
        saveReview(saveUser(), first, false);
        saveReview(saveUser(), second, false);
        SongVersionFixture.group(jdbc, first, second);

        assertThat(popularIds("genres=JAZZ&size=2")).containsExactly(first.getId(), other.getId());
        assertThat(popularIds("size=50")).doesNotContain(second.getId());
        mockMvc.perform(get("/api/songs/popular?genres=JAZZ&size=1"))
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    // 차트에는 나라에 맞는 판이 오르므로 목록에 보이는 판과 다를 수 있음
    @Test
    @Transactional
    void 다른_판이_차트나_장르_순위에_올라도_보이는_판이_그_순위를_잇는다() throws Exception {
        clearRanks();
        Song charted = saveTied("Jazz");
        Song chartedOther = saveTied("Jazz");
        Song ranked = saveTied("Jazz");
        Song rankedOther = saveTied("Jazz");
        Song unranked = saveTied("Jazz");
        chart("KR", 1, chartedOther);
        chart("US", 1, charted);
        genreTop("JAZZ", 1, rankedOther);
        jdbc.update("UPDATE songs SET version_group_id = ? WHERE id IN (?, ?)", charted.getId(), charted.getId(),
                chartedOther.getId());
        jdbc.update("UPDATE songs SET version_group_id = ? WHERE id IN (?, ?)", ranked.getId(), ranked.getId(),
                rankedOther.getId());

        assertThat(popularIds("size=3")).containsExactly(charted.getId(), ranked.getId(), unranked.getId());
    }

    @Test
    @Transactional
    void 다른_판에_평가한_곡도_평가한_곡으로_보고_뺀다() throws Exception {
        clearRanks();
        User user = saveUser();
        Song shown = saveTied("Jazz");
        Song rated = saveTied("Jazz");
        Song next = saveTied("Jazz");
        chart("KR", 1, shown);
        chart("KR", 2, next);
        saveReview(user, rated, false);
        jdbc.update("UPDATE songs SET version_group_id = ? WHERE id IN (?, ?)", shown.getId(), shown.getId(),
                rated.getId());

        assertThat(popularIds("size=1&excludeReviewed=true", user)).containsExactly(next.getId());
        assertThat(popularIds("genres=JAZZ&size=1&excludeReviewed=true", user)).containsExactly(next.getId());
        assertThat(popularIds("size=1&excludeReviewed=true", saveUser())).containsExactly(shown.getId());
    }

    private List<Long> popularIds(String query) throws Exception {
        return popularIds(query, null);
    }

    private List<Long> popularIds(String query, User user) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/songs/popular?" + query);
        if (user != null) {
            request.header("Authorization", "Bearer " + jwtUtil.createJwtToken(user.getId()));
        }
        String body = mockMvc.perform(request)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        List<Long> ids = new ArrayList<>();
        for (JsonNode node : objectMapper.readTree(body).get("content")) {
            ids.add(node.get("id").asLong());
        }
        return ids;
    }

    private List<Song> saveFiller(int count) {
        List<Song> songs = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            songs.add(saveSong("ZzFiller", BASE_REVIEW_COUNT - 1 - index, 1.0));
        }
        return songs;
    }

    // 되돌려지는 트랜잭션 안에서만 사용. 순위 자리가 유니크라 다른 테스트가 남긴 순위와 부딪히지 않게 비움
    private void clearRanks() {
        jdbc.update("DELETE FROM chart_entries");
        jdbc.update("DELETE FROM genre_top_tracks");
    }

    private void chart(String country, int rank, Song song) {
        jdbc.update("""
                INSERT INTO chart_entries (country, chart_type, rank, song_id, fetched_at)
                VALUES (?, 'SONGS', ?, ?, NOW())
                """, country, rank, song.getId());
    }

    private void genreTop(String genre, int position, Song song) {
        jdbc.update("INSERT INTO genre_top_tracks (genre, position, song_id, fetched_at) VALUES (?, ?, ?, NOW())",
                genre, position, song.getId());
    }

    private Song saveTied(String genre) {
        return saveSong(genre, TIED_REVIEW_COUNT, 3.0);
    }

    private Song saveSong(String genre, long reviewCount, double averageRating) {
        long sequence = SEQUENCE.incrementAndGet();
        Song song = new Song();
        song.setItunesTrackId(sequence);
        song.setTitle("곡 " + sequence);
        song.setArtist("가수");
        song.setGenre(genre);
        song.applyReviewStats(reviewCount, averageRating);
        return songRepository.save(song);
    }

    private User saveUser() {
        return userRepository.save(new User("popular-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private void saveReview(User user, Song song, boolean deleted) {
        Review review = new Review();
        review.setUser(user);
        review.setSong(song);
        review.setRating(BigDecimal.valueOf(4));
        if (deleted) {
            review.markDeleted();
        }
        reviewRepository.save(review);
    }
}
