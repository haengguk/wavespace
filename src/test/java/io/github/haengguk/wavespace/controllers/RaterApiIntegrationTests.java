package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.JwtUtil;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.Follow;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.FollowRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.SongVersionFixture;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Consumer;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@PostgreSqlIntegrationTest
class RaterApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());
    private static final LocalDateTime BASE = LocalDateTime.of(2026, 12, 1, 12, 0);

    @Autowired
    private MockMvc mockMvc;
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
    @Autowired
    private FollowRepository followRepository;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private JdbcTemplate jdbc;

    private Song song;
    private User viewer;
    private int minute;

    @BeforeEach
    void setUp() {
        minute = 0;
        song = saveSong();
        viewer = saveUser("viewer");
    }

    @Test
    void 별점만_남긴_사람을_최근_순으로_주고_글이나_다른_별점은_뺀다() throws Exception {
        User first = saveUser("first");
        User second = saveUser("second");
        rate(first, 5, null, null);
        rate(saveUser("text"), 5, null, "좋아요");
        rate(saveUser("title"), 5, "제목만", null);
        rate(saveUser("four"), 4, null, null);
        rate(second, 5, null, "   ");

        ratingOnly("5", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(2))
                .andExpect(jsonPath("$.withdrawnCount").value(0))
                .andExpect(jsonPath("$.content[*].username", contains(second.getUsername(), first.getUsername())))
                .andExpect(jsonPath("$.content[0].rating").value(5.0))
                .andExpect(jsonPath("$.content[0].ratedAt").exists())
                .andExpect(jsonPath("$.lead.username").value(second.getUsername()))
                .andExpect(jsonPath("$.last").value(true));
    }

    @Test
    void 별점을_고르지_않으면_모든_별점에서_별점만_남긴_사람을_최근_순으로_준다() throws Exception {
        User friend = saveUser("friend");
        User latest = saveUser("latest");
        User leaver = saveUser("leaver");
        follow(viewer, friend);
        rate(friend, 3.5, null, null);
        rate(saveUser("text"), 5, null, "좋아요");
        rate(leaver, 1, null, null);
        rate(latest, 5, null, null);
        withdraw(leaver);

        perform("/api/songs/" + song.getId() + "/raters/rating-only", viewer)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(3))
                .andExpect(jsonPath("$.withdrawnCount").value(1))
                .andExpect(jsonPath("$.content[*].username", contains(latest.getUsername(), friend.getUsername())))
                .andExpect(jsonPath("$.content[*].rating", contains(5.0, 3.5)))
                .andExpect(jsonPath("$.lead.username").value(friend.getUsername()))
                .andExpect(jsonPath("$.lead.rating").value(3.5));
    }

    @Test
    void 줄에_보일_사람은_팔로우한_사람이_먼저이고_목록_순서는_그대로다() throws Exception {
        User olderFriend = saveUser("older-friend");
        User friend = saveUser("friend");
        User latest = saveUser("latest");
        follow(viewer, olderFriend);
        follow(viewer, friend);
        rate(olderFriend, 5, null, null);
        rate(friend, 5, null, null);
        rate(latest, 5, null, null);

        ratingOnly("5", viewer)
                .andExpect(jsonPath("$.lead.username").value(friend.getUsername()))
                .andExpect(jsonPath("$.content[0].username").value(latest.getUsername()));
        ratingOnly("5", null)
                .andExpect(jsonPath("$.lead.username").value(latest.getUsername()));
        // 나를 팔로우한 사람은 해당하지 않음
        ratingOnly("5", friend)
                .andExpect(jsonPath("$.lead.username").value(latest.getUsername()));
    }

    @Test
    void 탈퇴한_회원은_인원에만_들어가고_이름은_나오지_않는다() throws Exception {
        User leaver = saveUser("leaver");
        follow(viewer, leaver);
        rate(leaver, 3, null, null);
        withdraw(leaver);

        ratingOnly("3", viewer)
                .andExpect(jsonPath("$.totalCount").value(1))
                .andExpect(jsonPath("$.withdrawnCount").value(1))
                .andExpect(jsonPath("$.lead", nullValue()))
                .andExpect(jsonPath("$.content", hasSize(0)))
                .andExpect(jsonPath("$.last").value(true));

        User member = saveUser("member");
        rate(member, 3, null, null);
        ratingOnly("3", viewer)
                .andExpect(jsonPath("$.totalCount").value(2))
                .andExpect(jsonPath("$.lead.username").value(member.getUsername()))
                .andExpect(jsonPath("$.content", hasSize(1)));
    }

    @Test
    void 지운_평가는_세지_않는다() throws Exception {
        Review review = rate(saveUser("deleted"), 5, null, null);
        review.markDeleted();
        reviewRepository.save(review);

        ratingOnly("5", null)
                .andExpect(jsonPath("$.totalCount").value(0))
                .andExpect(jsonPath("$.content", hasSize(0)));
    }

    @Test
    void 페이지로_나눠_받고_다음_페이지에는_줄에_보일_사람이_없다() throws Exception {
        User a = saveUser("a");
        User b = saveUser("b");
        User c = saveUser("c");
        rate(a, 5, null, null);
        rate(b, 5, null, null);
        rate(c, 5, null, null);

        perform("/api/songs/" + song.getId() + "/raters/rating-only?rating=5&size=2", null)
                .andExpect(jsonPath("$.content[*].username", contains(c.getUsername(), b.getUsername())))
                .andExpect(jsonPath("$.last").value(false));
        perform("/api/songs/" + song.getId() + "/raters/rating-only?rating=5&size=2&page=1", null)
                .andExpect(jsonPath("$.content[*].username", contains(a.getUsername())))
                .andExpect(jsonPath("$.totalCount").value(3))
                .andExpect(jsonPath("$.lead", nullValue()))
                .andExpect(jsonPath("$.last").value(true));
        perform("/api/songs/" + song.getId() + "/raters/rating-only?rating=5&size=50&page=2147483647", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(0)));
    }

    @Test
    void 별점_단위가_맞지_않으면_400이다() throws Exception {
        ratingOnly("4.3", null)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("별점은 0.5점 단위로 0.5~5.0 사이여야 합니다."));
    }

    @Test
    void 앨범과_아티스트도_iTunes_번호로_같은_결과를_준다() throws Exception {
        long collectionId = SEQUENCE.incrementAndGet();
        Album album = new Album();
        album.setItunesCollectionId(collectionId);
        album.setTitle("앨범 " + collectionId);
        album.setArtist("가수");
        Album savedAlbum = albumRepository.save(album);
        long artistId = SEQUENCE.incrementAndGet();
        Artist artist = artistRepository.save(new Artist(artistId, "가수 " + artistId));
        User friend = saveUser("friend");
        follow(viewer, friend);
        rate(friend, 4.5, null, null, review -> review.setAlbum(savedAlbum));
        rate(friend, 4.5, null, null, review -> review.setArtist(artist));

        perform("/api/albums/" + collectionId + "/raters/rating-only?rating=4.5", viewer)
                .andExpect(jsonPath("$.lead.username").value(friend.getUsername()))
                .andExpect(jsonPath("$.totalCount").value(1));
        perform("/api/artists/oasis/raters/rating-only?artistId=" + artistId + "&rating=4.5", viewer)
                .andExpect(jsonPath("$.lead.username").value(friend.getUsername()))
                .andExpect(jsonPath("$.totalCount").value(1));
        perform("/api/albums/" + collectionId + "/raters/followed", viewer)
                .andExpect(jsonPath("$[*].username", contains(friend.getUsername())));
    }

    @Test
    void 저장되지_않은_앨범과_아티스트는_빈_결과다() throws Exception {
        long unknown = SEQUENCE.incrementAndGet();
        perform("/api/albums/" + unknown + "/raters/rating-only?rating=5", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(0))
                .andExpect(jsonPath("$.last").value(true));
        perform("/api/artists/oasis/raters/rating-only?artistId=" + unknown + "&rating=5", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalCount").value(0));
        perform("/api/albums/" + unknown + "/raters/followed", viewer)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void 팔로우한_평가자는_글과_별점_모두_최근_순이고_탈퇴한_회원은_뺀다() throws Exception {
        User writer = saveUser("writer");
        User rater = saveUser("rater");
        User leaver = saveUser("leaver");
        follow(viewer, writer);
        follow(viewer, rater);
        follow(viewer, leaver);
        rate(writer, 4, "제목", "글");
        rate(rater, 2, null, null);
        rate(leaver, 5, null, null);
        rate(saveUser("stranger"), 5, null, null);
        rate(viewer, 5, null, null);
        withdraw(leaver);

        perform("/api/songs/" + song.getId() + "/raters/followed", viewer)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].username", contains(rater.getUsername(), writer.getUsername())));
        perform("/api/songs/" + song.getId() + "/raters/followed", null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    void 다른_판에_평가한_사람도_같은_곡의_평가자로_함께_준다() throws Exception {
        Song other = saveSong();
        User here = saveUser("here");
        User there = saveUser("there");
        follow(viewer, here);
        follow(viewer, there);
        rate(here, 5, null, null);
        rate(there, 5, null, null, review -> review.setSong(other));
        SongVersionFixture.group(jdbc, song, other);

        for (Song version : new Song[]{song, other}) {
            perform("/api/songs/" + version.getId() + "/raters/rating-only?rating=5", viewer)
                    .andExpect(jsonPath("$.totalCount").value(2))
                    .andExpect(jsonPath("$.lead.username").value(there.getUsername()))
                    .andExpect(jsonPath("$.content[*].username", contains(there.getUsername(), here.getUsername())));
            perform("/api/songs/" + version.getId() + "/raters/followed", viewer)
                    .andExpect(jsonPath("$[*].username", contains(there.getUsername(), here.getUsername())));
        }
    }

    private ResultActions ratingOnly(String rating, User as) throws Exception {
        return perform("/api/songs/" + song.getId() + "/raters/rating-only?rating=" + rating, as);
    }

    private ResultActions perform(String url, User as) throws Exception {
        return mockMvc.perform(as == null
                ? get(url)
                : get(url).header("Authorization", "Bearer " + jwtUtil.createJwtToken(as.getId())));
    }

    private Review rate(User user, double rating, String headline, String comment) {
        return rate(user, rating, headline, comment, review -> review.setSong(song));
    }

    private Review rate(User user, double rating, String headline, String comment, Consumer<Review> target) {
        Review review = new Review();
        review.setUser(user);
        target.accept(review);
        review.setRating(BigDecimal.valueOf(rating));
        review.setHeadline(headline);
        review.setComment(comment);
        review.setCreatedAt(BASE.plusMinutes(minute++));
        return reviewRepository.save(review);
    }

    private void follow(User follower, User followee) {
        followRepository.save(new Follow(follower, followee));
    }

    private void withdraw(User user) {
        transactionTemplate.executeWithoutResult(status ->
                userRepository.findById(user.getId()).orElseThrow().withdraw("unusable"));
    }

    private User saveUser(String name) {
        return userRepository.save(new User(name + "-" + SEQUENCE.incrementAndGet(), "unused"));
    }

    private Song saveSong() {
        long sequence = SEQUENCE.incrementAndGet();
        Song saved = new Song();
        saved.setItunesTrackId(sequence);
        saved.setTitle("곡 " + sequence);
        saved.setArtist("가수");
        return songRepository.save(saved);
    }
}
