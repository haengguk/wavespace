package io.github.haengguk.wavespace.controllers;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 다른 테스트가 만든 글과 DB를 함께 쓰므로 목록 전체가 아닌 이 테스트가 만든 곡의 포함 여부와 앞뒤 순서만 확인
@PostgreSqlIntegrationTest
class BoardPopularSongsApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private PostRepository postRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private UserRepository userRepository;

    @Test
    void 비로그인도_쓴_사람_수_순으로_받고_한_사람의_여러_글은_한_명으로_세며_삭제글은_세지_않는다() throws Exception {
        Song top = saveSong("추천 곡");
        Song second = saveSong("추천 곡");
        for (int index = 0; index < 4; index++) {
            savePosts(saveUser(), top, 1, false);
        }
        savePosts(saveUser(), second, 4, false);
        savePosts(saveUser(), second, 1, false);
        savePosts(saveUser(), second, 1, false);
        for (int index = 0; index < 3; index++) {
            savePosts(saveUser(), second, 1, true);
        }

        JsonNode songs = popularSongs();

        int topIndex = indexOf(songs, top);
        int secondIndex = indexOf(songs, second);
        assertThat(topIndex).isNotNegative().isLessThan(secondIndex);
        JsonNode topSong = songs.get(topIndex);
        assertThat(topSong.get("authorCount").asLong()).isEqualTo(4);
        assertThat(topSong.get("postCount").asLong()).isEqualTo(4);
        assertThat(topSong.get("title").asText()).isEqualTo(top.getTitle());
        assertThat(topSong.get("itunesTrackId").asLong()).isEqualTo(top.getItunesTrackId());
        JsonNode secondSong = songs.get(secondIndex);
        assertThat(secondSong.get("authorCount").asLong()).isEqualTo(3);
        assertThat(secondSong.get("postCount").asLong()).isEqualTo(6);
    }

    @Test
    void 기간_밖의_글과_쓴_사람이_한_명뿐인_곡은_빠진다() throws Exception {
        LocalDateTime outside = LocalDateTime.now().minusDays(31);
        Song old = saveSong("지난 곡");
        for (int index = 0; index < 3; index++) {
            backdate(savePosts(saveUser(), old, 1, false), outside);
        }
        Song halfOld = saveSong("반쯤 지난 곡");
        savePosts(saveUser(), halfOld, 1, false);
        backdate(savePosts(saveUser(), halfOld, 1, false), outside);
        Song solo = saveSong("혼자 쓴 곡");
        savePosts(saveUser(), solo, 5, false);
        Song fresh = saveSong("요즘 곡");
        savePosts(saveUser(), fresh, 1, false);
        savePosts(saveUser(), fresh, 1, false);

        JsonNode songs = popularSongs();

        assertThat(indexOf(songs, old)).isNegative();
        assertThat(indexOf(songs, halfOld)).isNegative();
        assertThat(indexOf(songs, solo)).isNegative();
        int freshIndex = indexOf(songs, fresh);
        assertThat(freshIndex).isNotNegative();
        assertThat(songs.get(freshIndex).get("authorCount").asLong()).isEqualTo(2);
    }

    @Test
    void 같은_곡의_다른_판은_묶어서_세고_글이_많은_판으로_보여_준다() throws Exception {
        long sequence = SEQUENCE.incrementAndGet();
        Song album = saveSong("묶음 곡 " + sequence, "묶음 가수 " + sequence);
        Song single = saveSong("묶음 곡 " + sequence + " (Single Version)", "묶음 가수 " + sequence);
        savePosts(saveUser(), album, 2, false);
        savePosts(saveUser(), single, 1, false);

        JsonNode songs = popularSongs();

        assertThat(indexOf(songs, single)).isNegative();
        int albumIndex = indexOf(songs, album);
        assertThat(albumIndex).isNotNegative();
        assertThat(songs.get(albumIndex).get("authorCount").asLong()).isEqualTo(2);
        assertThat(songs.get(albumIndex).get("postCount").asLong()).isEqualTo(3);
    }

    @Test
    void 개수는_1에서_10으로_제한된다() throws Exception {
        mockMvc.perform(get("/api/board/popular-songs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(lessThanOrEqualTo(5)));
        mockMvc.perform(get("/api/board/popular-songs").param("size", "500"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(lessThanOrEqualTo(10)));
        mockMvc.perform(get("/api/board/popular-songs").param("size", "0"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(lessThanOrEqualTo(1)));
    }

    private JsonNode popularSongs() throws Exception {
        String body = mockMvc.perform(get("/api/board/popular-songs").param("size", "10"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body);
    }

    private int indexOf(JsonNode songs, Song song) {
        for (int index = 0; index < songs.size(); index++) {
            if (songs.get(index).get("songId").asLong() == song.getId()) {
                return index;
            }
        }
        return -1;
    }

    private User saveUser() {
        return userRepository.save(new User("popular-songs-" + SEQUENCE.incrementAndGet(), "encoded"));
    }

    private Song saveSong(String titlePrefix) {
        return saveSong(titlePrefix + " " + SEQUENCE.incrementAndGet(), "가수");
    }

    private Song saveSong(String title, String artist) {
        Song song = new Song();
        song.setItunesTrackId(SEQUENCE.incrementAndGet());
        song.setTitle(title);
        song.setArtist(artist);
        return songRepository.save(song);
    }

    private List<Post> savePosts(User author, Song song, int count, boolean deleted) {
        List<Post> posts = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            Post post = new Post();
            post.setTitle("글 " + index);
            post.setContent("내용");
            post.setUser(author);
            post.setSong(song);
            if (deleted) {
                post.markDeleted();
            }
            posts.add(post);
        }
        return postRepository.saveAll(posts);
    }

    // 작성 시각은 저장 시점으로만 정해져 SQL로 직접 변경
    private void backdate(List<Post> posts, LocalDateTime createdAt) {
        for (Post post : posts) {
            jdbcTemplate.update("update posts set created_at = ? where id = ?", createdAt, post.getId());
        }
    }
}
