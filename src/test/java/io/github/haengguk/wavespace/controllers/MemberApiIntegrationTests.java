package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Follow;
import io.github.haengguk.wavespace.models.PreferredGenre;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static io.github.haengguk.wavespace.support.AuthTestClient.IP_HEADER;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 다른 테스트의 회원과 섞이지 않도록 테스트마다 고유한 이름 조각을 쓰고 그 이름으로 찾음
@PostgreSqlIntegrationTest
class MemberApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 300);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private FollowRepository followRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private JwtUtil jwtUtil;
    @Autowired
    private Clock clock;

    private final List<Follow> follows = new ArrayList<>();
    private final List<Review> reviews = new ArrayList<>();
    private final List<Song> songs = new ArrayList<>();
    private final List<User> users = new ArrayList<>();

    @AfterEach
    void tearDown() {
        followRepository.deleteAll(follows);
        reviewRepository.deleteAll(reviews);
        songRepository.deleteAll(songs);
        users.forEach(user -> jdbcTemplate.update("delete from user_preferred_genres where user_id = ?",
                user.getId()));
        userRepository.deleteAll(users);
        follows.clear();
        reviews.clear();
        songs.clear();
        users.clear();
    }

    @Test
    void 이름_검색은_대소문자_없이_정확히_같음_앞부분_일치_중간_포함_순이다() throws Exception {
        String token = token();
        User contained = saveUser("x" + token);
        User longer = saveUser(token + "zzz");
        User exact = saveUser(token.toUpperCase());
        User shorter = saveUser(token + "z");

        perform(get("/api/users/search").param("q", token).param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id").value(contains(exact.getId().intValue(),
                        shorter.getId().intValue(), longer.getId().intValue(), contained.getId().intValue())))
                .andExpect(jsonPath("$[0].recentReviewCount").value(nullValue()));
        // 기본 3명
        perform(get("/api/users/search").param("q", token.toUpperCase()))
                .andExpect(jsonPath("$", hasSize(3)));
    }

    @Test
    void 검색어의_퍼센트와_밑줄은_글자_그대로_찾는다() throws Exception {
        String token = token();
        User underscore = saveUser(token + "_a");
        saveUser(token + "ba");

        perform(get("/api/users/search").param("q", token + "_").param("size", "10"))
                .andExpect(jsonPath("$[*].id").value(contains(underscore.getId().intValue())));
        perform(get("/api/users/search").param("q", token + "%").param("size", "10"))
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void 빈_검색어나_아이디보다_긴_검색어는_조회_없이_빈_목록이다() throws Exception {
        perform(get("/api/users/search").param("q", "  ")).andExpect(jsonPath("$", hasSize(0)));
        perform(get("/api/users/search")).andExpect(jsonPath("$", hasSize(0)));
        perform(get("/api/users/search").param("q", "a".repeat(21))).andExpect(jsonPath("$", hasSize(0)));
        perform(get("/api/users").param("q", "a".repeat(21)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void 행에는_리뷰_수_팔로워_수_장르_앞_두_개_자른_소개와_내_팔로우_여부가_담긴다() throws Exception {
        String token = token();
        User member = saveUser(token + "a");
        member.setBio("소".repeat(100));
        member.replacePreferredGenres(EnumSet.of(PreferredGenre.ROCK, PreferredGenre.KPOP, PreferredGenre.POP));
        userRepository.save(member);
        saveReview(member, 0);
        saveReview(member, 0);
        User viewer = saveUser(token + "viewer");
        follow(viewer, member);
        User withdrawnFollower = saveUser(token + "gone");
        follow(withdrawnFollower, member);
        withdrawnFollower.withdraw("unusable");
        userRepository.save(withdrawnFollower);

        perform(get("/api/users/search").param("q", token + "a")
                .header(HttpHeaders.AUTHORIZATION, bearer(viewer)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].username").value(token + "a"))
                .andExpect(jsonPath("$[0].bio").value("소".repeat(80) + "…"))
                .andExpect(jsonPath("$[0].reviewCount").value(2))
                // 탈퇴한 팔로워는 세지 않음
                .andExpect(jsonPath("$[0].followerCount").value(1))
                .andExpect(jsonPath("$[0].genres").value(contains("K-Pop", "팝")))
                .andExpect(jsonPath("$[0].followedByMe").value(true));
        perform(get("/api/users/search").param("q", token + "a"))
                .andExpect(jsonPath("$[0].followedByMe").value(false));
    }

    @Test
    void 탈퇴한_회원은_검색과_목록에_나오지_않는다() throws Exception {
        String token = token();
        User withdrawn = saveUser(token + "bye");
        jdbcTemplate.update("update users set deleted_at = now() where id = ?", withdrawn.getId());

        perform(get("/api/users/search").param("q", token)).andExpect(jsonPath("$", hasSize(0)));
        perform(get("/api/users").param("q", token).param("sort", "new"))
                .andExpect(jsonPath("$.items", hasSize(0)))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void 팔로워_많은_순은_팔로워_수_다음_최신_가입_순이다() throws Exception {
        String token = token();
        User one = saveUser(token + "a");
        User none = saveUser(token + "b");
        User two = saveUser(token + "c");
        User tiedOne = saveUser(token + "d");
        follow(saveUser(token()), two);
        follow(saveUser(token()), two);
        follow(saveUser(token()), one);
        follow(saveUser(token()), tiedOne);

        perform(get("/api/users").param("sort", "followers").param("q", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(contains(two.getId().intValue(),
                        tiedOne.getId().intValue(), one.getId().intValue(), none.getId().intValue())))
                .andExpect(jsonPath("$.items[0].followerCount").value(2))
                .andExpect(jsonPath("$.items[0].recentReviewCount").value(nullValue()))
                .andExpect(jsonPath("$.totalElements").value(4));
    }

    @Test
    void 최근_가입_순은_id_역순이고_페이지를_나눈다() throws Exception {
        String token = token();
        User first = saveUser(token + "a");
        User second = saveUser(token + "b");
        User third = saveUser(token + "c");

        perform(get("/api/users").param("sort", "new").param("q", token).param("size", "2"))
                .andExpect(jsonPath("$.items[*].id").value(contains(third.getId().intValue(),
                        second.getId().intValue())))
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(2));
        perform(get("/api/users").param("sort", "new").param("q", token).param("size", "2").param("page", "1"))
                .andExpect(jsonPath("$.items[*].id").value(contains(first.getId().intValue())));
    }

    @Test
    void 검색어가_있으면_정렬보다_이름_일치_순서가_먼저다() throws Exception {
        String token = token();
        User contained = saveUser("a" + token);
        User prefix = saveUser(token + "a");
        follow(saveUser(token()), contained);

        perform(get("/api/users").param("sort", "followers").param("q", token))
                .andExpect(jsonPath("$.items[*].id").value(contains(prefix.getId().intValue(),
                        contained.getId().intValue())));
    }

    @Test
    void 활발한_순은_기간_안_리뷰_수_다음_받은_좋아요_합이고_검색하면_리뷰가_없어도_나온다() throws Exception {
        String token = token();
        User busy = saveUser(token + "a");
        User liked = saveUser(token + "b");
        User plain = saveUser(token + "c");
        User quiet = saveUser(token + "d");
        saveReview(busy, 0);
        saveReview(busy, 0);
        saveReview(liked, 5);
        saveReview(plain, 1);
        // 기간 밖 리뷰는 세지 않음
        Review old = saveReview(quiet, 9);
        jdbcTemplate.update("update reviews set created_at = now() - interval '40 days' where id = ?", old.getId());

        perform(get("/api/users").param("q", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(contains(busy.getId().intValue(),
                        liked.getId().intValue(), plain.getId().intValue(), quiet.getId().intValue())))
                .andExpect(jsonPath("$.items[0].recentReviewCount").value(2))
                .andExpect(jsonPath("$.items[3].recentReviewCount").value(0))
                .andExpect(jsonPath("$.items[3].reviewCount").value(1));
    }

    @Test
    void 검색어가_없는_활발한_순은_기간_안에_리뷰를_쓴_회원만_센다() throws Exception {
        String token = token();
        User active = saveUser(token + "a");
        User idle = saveUser(token + "b");
        saveReview(active, 0);

        List<Long> ids = new ArrayList<>();
        long total = -1;
        for (int page = 0; ; page++) {
            JsonNode body = json(perform(get("/api/users").param("size", "50").param("page", String.valueOf(page))));
            total = body.get("totalElements").asLong();
            body.get("items").forEach(item -> {
                ids.add(item.get("id").asLong());
                assertThat(item.get("recentReviewCount").asLong()).isPositive();
            });
            if (page + 1 >= body.get("totalPages").asInt()) {
                break;
            }
        }

        assertThat(ids).contains(active.getId()).doesNotContain(idle.getId()).hasSize((int) total);
        // 컨테이너 DB의 시간대가 다를 수 있어 now() 대신 서비스와 같은 시계로 기간 계산
        Long expected = jdbcTemplate.queryForObject("""
                select count(distinct r.user_id) from reviews r join users u on u.id = r.user_id
                where r.deleted_at is null and u.deleted_at is null and r.created_at >= ?
                """, Long.class, LocalDateTime.now(clock).minusDays(30));
        assertThat(total).isEqualTo(expected);
    }

    @Test
    void 잘못된_정렬은_400이고_큰_페이지_크기는_50으로_줄인다() throws Exception {
        perform(get("/api/users").param("sort", "popular"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
        perform(get("/api/users").param("sort", "new").param("size", "500"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(50));
    }

    @Test
    void 같은_IP가_두_경로를_합쳐_분당_60회를_넘기면_429다() throws Exception {
        String ip = uniqueIp();
        for (int attempt = 0; attempt < 30; attempt++) {
            mockMvc.perform(get("/api/users/search").param("q", "a").header(IP_HEADER, ip))
                    .andExpect(status().isOk());
            mockMvc.perform(get("/api/users").param("sort", "new").header(IP_HEADER, ip))
                    .andExpect(status().isOk());
        }

        mockMvc.perform(get("/api/users/search").param("q", "a").header(IP_HEADER, ip))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER));
        mockMvc.perform(get("/api/users/search").param("q", "a").header(IP_HEADER, uniqueIp()))
                .andExpect(status().isOk());
    }

    private ResultActions perform(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.header(IP_HEADER, uniqueIp()));
    }

    private JsonNode json(ResultActions result) throws Exception {
        return objectMapper.readTree(result.andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString());
    }

    // 소문자와 숫자로만 된 고유 조각. 아이디 규칙(20자)보다 짧게
    private static String token() {
        return "m" + Long.toString(SEQUENCE.incrementAndGet(), 36);
    }

    private String bearer(User user) {
        return "Bearer " + jwtUtil.createJwtToken(user.getId());
    }

    private User saveUser(String username) {
        User user = userRepository.save(new User(username, "encoded"));
        users.add(user);
        return user;
    }

    private void follow(User follower, User followee) {
        follows.add(followRepository.save(new Follow(follower, followee)));
    }

    private Review saveReview(User user, int likes) {
        Song song = new Song();
        song.setItunesTrackId(SEQUENCE.incrementAndGet());
        song.setTitle("회원 테스트 곡");
        song.setArtist("가수");
        songs.add(songRepository.save(song));
        Review review = new Review();
        review.setUser(user);
        review.setSong(song);
        review.setRating(new BigDecimal("4.0"));
        Review saved = reviewRepository.save(review);
        reviews.add(saved);
        if (likes > 0) {
            jdbcTemplate.update("update reviews set like_count = ? where id = ?", likes, saved.getId());
        }
        return saved;
    }
}
