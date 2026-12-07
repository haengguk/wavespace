package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.ArtistImageStatus;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Concert;
import io.github.haengguk.wavespace.models.ConcertListing;
import io.github.haengguk.wavespace.models.MbidSource;
import io.github.haengguk.wavespace.models.MusicList;
import io.github.haengguk.wavespace.models.MusicListItem;
import io.github.haengguk.wavespace.models.Post;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ConcertRepository;
import io.github.haengguk.wavespace.repositories.MusicListItemRepository;
import io.github.haengguk.wavespace.repositories.MusicListRepository;
import io.github.haengguk.wavespace.repositories.PostRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.MusicSearchService;
import io.github.haengguk.wavespace.services.setlist.SetlistFmClient;
import io.github.haengguk.wavespace.services.setlist.SetlistFmResponse;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.util.UriUtils;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static io.github.haengguk.wavespace.support.AuthTestClient.IP_HEADER;
import static io.github.haengguk.wavespace.support.AuthTestClient.uniqueIp;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 응답은 10분 캐시되므로 테스트마다 새 번호를 쓰고, 요청마다 다른 IP로 횟수 제한 카운터가 섞이지 않게 함
@PostgreSqlIntegrationTest
class OgPreviewApiIntegrationTests {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 900);
    private static final String COVER_100 = "https://is1-ssl.mzstatic.com/image/thumb/Music/abc/100x100bb.jpg";
    private static final String COVER_600 = "https://is1-ssl.mzstatic.com/image/thumb/Music/abc/600x600bb.jpg";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private MusicListRepository musicListRepository;
    @Autowired
    private MusicListItemRepository musicListItemRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private ArtistRepository artistRepository;
    @Autowired
    private PostRepository postRepository;
    @Autowired
    private ConcertRepository concertRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private MusicSearchService musicSearchService;
    @MockitoBean
    private SetlistFmClient setlistFmClient;

    private final List<Post> posts = new ArrayList<>();
    private final List<Concert> concerts = new ArrayList<>();
    private final List<Review> reviews = new ArrayList<>();
    private final List<MusicListItem> items = new ArrayList<>();
    private final List<MusicList> lists = new ArrayList<>();
    private final List<Song> songs = new ArrayList<>();
    private final List<Album> albums = new ArrayList<>();
    private final List<Artist> artists = new ArrayList<>();
    private final List<User> users = new ArrayList<>();

    // 다른 테스트의 일괄 삭제가 FK에 막히지 않도록 만든 행을 자식부터 정리
    @BeforeEach
    void setUp() {
        reset(setlistFmClient);
        when(setlistFmClient.configured()).thenReturn(true);
    }

    @AfterEach
    void tearDown() {
        postRepository.deleteAll(posts);
        concertRepository.deleteAll(concerts);
        musicListItemRepository.deleteAll(items);
        musicListRepository.deleteAll(lists);
        reviewRepository.deleteAll(reviews);
        songRepository.deleteAll(songs);
        albumRepository.deleteAll(albums);
        artistRepository.deleteAll(artists);
        userRepository.deleteAll(users);
        posts.clear();
        concerts.clear();
        items.clear();
        lists.clear();
        reviews.clear();
        songs.clear();
        albums.clear();
        artists.clear();
        users.clear();
    }

    @Test
    void 저장된_곡은_제목_아티스트_평점_600_커버를_돌려주고_로그인_없이_캐시_헤더를_받는다() throws Exception {
        Song song = saveSong("좋은 노래", "좋은 가수", 2017, COVER_100);
        song.applyReviewStats(12, 3.4);
        songRepository.save(song);

        preview("songs", song.getItunesTrackId())
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "public, max-age=600"))
                .andExpect(jsonPath("$.title").value("좋은 노래 · 좋은 가수"))
                .andExpect(jsonPath("$.description").value("곡 · 2017 · ★ 3.4 (평가 12)"))
                .andExpect(jsonPath("$.image").value(COVER_600))
                .andExpect(jsonPath("$.path").value("/songs/" + song.getItunesTrackId()));
    }

    @Test
    void 평가가_없는_곡은_안내_문구를_쓰고_발매_연도를_모르면_뺀다() throws Exception {
        Song song = saveSong("신곡", "신인", 0, null);

        preview("songs", song.getItunesTrackId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value("곡 · 아직 평가가 없어요"))
                .andExpect(jsonPath("$.image").value(nullValue()));
    }

    @Test
    void 스토어에서_내려간_곡은_이미지만_숨기고_요청으로_내린_곡은_404다() throws Exception {
        Song unavailable = saveSong("내려간 곡", "가수", 2020, COVER_100);
        unavailable.setCatalogStatus(CatalogStatus.UNAVAILABLE);
        songRepository.save(unavailable);
        Song removed = saveSong("삭제 곡", "가수", 2020, COVER_100);
        removed.setCatalogStatus(CatalogStatus.REMOVED);
        songRepository.save(removed);

        preview("songs", unavailable.getItunesTrackId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("내려간 곡 · 가수"))
                .andExpect(jsonPath("$.image").value(nullValue()));
        preview("songs", removed.getItunesTrackId())
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void 저장되지_않은_곡은_외부_조회_없이_404다() throws Exception {
        preview("songs", SEQUENCE.incrementAndGet()).andExpect(status().isNotFound());
        preview("albums", SEQUENCE.incrementAndGet()).andExpect(status().isNotFound());

        verifyNoInteractions(musicSearchService);
    }

    @Test
    void 앨범은_앨범_문구와_커버를_돌려주고_요청으로_내린_앨범은_404다() throws Exception {
        Album album = saveAlbum("좋은 앨범", 2019, COVER_100);
        album.applyReviewStats(3, 4.0);
        albumRepository.save(album);
        Album removed = saveAlbum("삭제 앨범", 2019, COVER_100);
        removed.setCatalogStatus(CatalogStatus.REMOVED);
        albumRepository.save(removed);

        preview("albums", album.getItunesCollectionId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("좋은 앨범 · 앨범 가수"))
                .andExpect(jsonPath("$.description").value("앨범 · 2019 · ★ 4.0 (평가 3)"))
                .andExpect(jsonPath("$.image").value(COVER_600))
                .andExpect(jsonPath("$.path").value("/albums/" + album.getItunesCollectionId()));
        preview("albums", removed.getItunesCollectionId()).andExpect(status().isNotFound());
    }

    @Test
    void 리뷰는_작성자와_대상_제목_별점_본문_앞_100자를_돌려준다() throws Exception {
        Song song = saveSong("리뷰 곡", "가수", 2018, COVER_100);
        User author = saveUser("reviewer");
        String comment = "가".repeat(130);
        Review review = saveReview(author, song, "4.5", comment);

        preview("reviews", review.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("reviewer" + author.getId() + "님의 리뷰 곡 리뷰"))
                .andExpect(jsonPath("$.description").value("★ 4.5 · " + "가".repeat(100) + "…"))
                .andExpect(jsonPath("$.image").value(COVER_600))
                .andExpect(jsonPath("$.path").value("/reviews/" + review.getId()));
    }

    @Test
    void 본문이_없는_리뷰는_별점만_보여_준다() throws Exception {
        Song song = saveSong("별점 곡", "가수", 2018, null);
        Review review = saveReview(saveUser("rater"), song, "3.0", "   ");

        preview("reviews", review.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value("★ 3.0"))
                .andExpect(jsonPath("$.image").value(nullValue()));
    }

    @Test
    void 삭제된_리뷰와_없는_리뷰는_404다() throws Exception {
        Song song = saveSong("삭제될 곡", "가수", 2018, COVER_100);
        Review deleted = saveReview(saveUser("gone"), song, "2.0", "지운 글");
        deleted.markDeleted();
        reviewRepository.save(deleted);

        preview("reviews", deleted.getId()).andExpect(status().isNotFound());
        preview("reviews", SEQUENCE.incrementAndGet()).andExpect(status().isNotFound());
    }

    @Test
    void 리스트는_작성자_개수_설명_앞_80자와_첫_번째로_보이는_커버를_돌려준다() throws Exception {
        User owner = saveUser("curator");
        Song withoutCover = saveSong("커버 없는 곡", "가수", 2018, null);
        Song withCover = saveSong("커버 있는 곡", "가수", 2018, COVER_100);
        MusicList list = saveList(owner, "내 최애", "나".repeat(100), withoutCover, withCover);

        preview("lists", list.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("내 최애"))
                .andExpect(jsonPath("$.description")
                        .value("curator" + owner.getId() + "님의 리스트 · 2개 · " + "나".repeat(80) + "…"))
                .andExpect(jsonPath("$.image").value(COVER_600))
                .andExpect(jsonPath("$.path").value("/lists/" + list.getId()));
    }

    @Test
    void 설명이_없는_리스트는_개수까지만_보여_주고_빈_리스트와_삭제된_리스트는_404다() throws Exception {
        User owner = saveUser("curator");
        MusicList plain = saveList(owner, "설명 없음", null, saveSong("곡", "가수", 2018, null));
        MusicList empty = saveList(owner, "비어 있음", null);
        MusicList deleted = saveList(owner, "지운 리스트", null, saveSong("곡2", "가수", 2018, null));
        deleted.markDeleted();
        musicListRepository.save(deleted);

        preview("lists", plain.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value("curator" + owner.getId() + "님의 리스트 · 1개"));
        preview("lists", empty.getId()).andExpect(status().isNotFound());
        preview("lists", deleted.getId()).andExpect(status().isNotFound());
    }

    @Test
    void 사용자는_아이디와_리뷰_리스트_수만_돌려주고_이미지는_없다() throws Exception {
        User user = saveUser("profile");
        Song song = saveSong("곡", "가수", 2018, null);
        saveReview(user, song, "4.0", "좋아요");
        saveList(user, "공개", null, song);
        saveList(user, "비공개 빈 리스트", null);

        preview("users", user.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value(user.getUsername()))
                .andExpect(jsonPath("$.description").value("리뷰 1 · 리스트 1"))
                .andExpect(jsonPath("$.image").value(nullValue()))
                .andExpect(jsonPath("$.path").value("/users/" + user.getId()));
    }

    @Test
    void 탈퇴한_사용자와_없는_사용자는_404다() throws Exception {
        User withdrawn = saveUser("bye");
        withdrawn.withdraw("unusable");
        userRepository.save(withdrawn);

        preview("users", withdrawn.getId()).andExpect(status().isNotFound());
        preview("users", SEQUENCE.incrementAndGet()).andExpect(status().isNotFound());
    }

    @Test
    void 아티스트는_이름으로_찾고_평가_수와_평균을_돌려준다() throws Exception {
        String name = "통계 가수 " + SEQUENCE.incrementAndGet();
        Song song = saveSong("곡", name, 2018, null);
        song.applyReviewStats(5, 3.1);
        songRepository.save(song);

        mockMvc.perform(get("/api/og/artists/{name}", name).header(IP_HEADER, uniqueIp()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value(name))
                .andExpect(jsonPath("$.description").value("평가 5 · 평균 ★ 3.1"))
                .andExpect(jsonPath("$.image").value(nullValue()))
                .andExpect(jsonPath("$.path")
                        .value("/artists/" + UriUtils.encodePathSegment(name, StandardCharsets.UTF_8)));
    }

    @Test
    void 위키미디어_사진이_있으면_사진_주소와_크레딧을_함께_돌려준다() throws Exception {
        String name = "사진 가수 " + SEQUENCE.incrementAndGet();
        long artistId = SEQUENCE.incrementAndGet();
        Song song = saveSong("곡", name, 2018, null);
        song.setItunesArtistId(artistId);
        songRepository.save(song);
        Artist artist = new Artist(artistId, name);
        artist.applyFoundImage("Q1", "Artist photo.jpg", "김사진", "CC BY-SA 4.0",
                "https://creativecommons.org/licenses/by-sa/4.0", LocalDateTime.now());
        artists.add(artistRepository.save(artist));

        mockMvc.perform(get("/api/og/artists/{name}", name).header(IP_HEADER, uniqueIp()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.image")
                        .value("https://commons.wikimedia.org/wiki/Special:FilePath/Artist%20photo.jpg?width=600"))
                .andExpect(jsonPath("$.description").value("아직 평가가 없어요 · 사진: 김사진 · CC BY-SA 4.0"));
    }

    @Test
    void 사진이_없거나_확인_전인_아티스트는_이미지와_크레딧이_없다() throws Exception {
        String name = "대기 가수 " + SEQUENCE.incrementAndGet();
        long artistId = SEQUENCE.incrementAndGet();
        Song song = saveSong("곡", name, 2018, null);
        song.setItunesArtistId(artistId);
        songRepository.save(song);
        Artist artist = new Artist(artistId, name);
        artist.setImageStatus(ArtistImageStatus.PENDING);
        artists.add(artistRepository.save(artist));

        mockMvc.perform(get("/api/og/artists/{name}", name).header(IP_HEADER, uniqueIp()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.image").value(nullValue()))
                .andExpect(jsonPath("$.description").value("아직 평가가 없어요"));
    }

    @Test
    void 저장된_곡이_없는_아티스트와_알_수_없는_종류_숫자가_아닌_번호는_404다() throws Exception {
        mockMvc.perform(get("/api/og/artists/{name}", "없는 가수 " + SEQUENCE.incrementAndGet())
                        .header(IP_HEADER, uniqueIp()))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/og/posts/1").header(IP_HEADER, uniqueIp())).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/og/songs/abc").header(IP_HEADER, uniqueIp())).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/og/songs/-1").header(IP_HEADER, uniqueIp())).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/og/artists/{name}", "가".repeat(201)).header(IP_HEADER, uniqueIp()))
                .andExpect(status().isNotFound());
    }

    @Test
    void 글은_제목과_작성자_댓글_수_본문_앞_100자와_첨부_곡_커버를_돌려준다() throws Exception {
        User author = saveUser("writer");
        Song song = saveSong("첨부 곡", "가수", 2018, COVER_100);
        Post post = savePost(author, "같이 들어요", "다".repeat(130), song, 3);

        preview("board", post.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("같이 들어요"))
                .andExpect(jsonPath("$.description")
                        .value("writer" + author.getId() + "님의 글 · 댓글 3 · " + "다".repeat(100) + "…"))
                .andExpect(jsonPath("$.image").value(COVER_600))
                .andExpect(jsonPath("$.path").value("/board/" + post.getId()));
    }

    @Test
    void 곡이_없거나_내린_곡을_첨부한_글은_이미지가_없고_탈퇴한_작성자의_글도_보인다() throws Exception {
        User withdrawn = saveUser("leaver");
        Post plain = savePost(withdrawn, "곡 없는 글", "본문", null, 0);
        withdrawn.withdraw("unusable");
        userRepository.save(withdrawn);
        Song removed = saveSong("내린 곡", "가수", 2018, COVER_100);
        removed.setCatalogStatus(CatalogStatus.REMOVED);
        songRepository.save(removed);
        Post withRemoved = savePost(saveUser("writer"), "내린 곡 글", null, removed, 0);

        preview("board", plain.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value("탈퇴한 사용자님의 글 · 댓글 0 · 본문"))
                .andExpect(jsonPath("$.image").value(nullValue()));
        preview("board", withRemoved.getId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.image").value(nullValue()));
    }

    @Test
    void 삭제된_글과_없는_글은_404다() throws Exception {
        Post deleted = savePost(saveUser("writer"), "지운 글", "본문", null, 0);
        deleted.markDeleted();
        postRepository.save(deleted);

        preview("board", deleted.getId()).andExpect(status().isNotFound());
        preview("board", SEQUENCE.incrementAndGet()).andExpect(status().isNotFound());
        mockMvc.perform(get("/api/og/board/abc").header(IP_HEADER, uniqueIp())).andExpect(status().isNotFound());
    }

    @Test
    void 공연은_공연명_기간_시설_이름_출처와_KOPIS_포스터를_돌려준다() throws Exception {
        Concert concert = saveConcert("연말 콘서트", LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 21),
                "올림픽홀 (대공연장)");
        Concert oneDay = saveConcert("하루 공연", LocalDate.of(2026, 12, 24), LocalDate.of(2026, 12, 24), "클럽");

        preview("concerts", concert.getKopisId())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("연말 콘서트"))
                .andExpect(jsonPath("$.description").value("2026.12.20 – 12.21 · 올림픽홀 · 공연 정보 KOPIS"))
                .andExpect(jsonPath("$.image").value("https://www.kopis.or.kr/upload/poster.gif"))
                .andExpect(jsonPath("$.path").value("/concerts/" + concert.getKopisId()));
        preview("concerts", oneDay.getKopisId())
                .andExpect(jsonPath("$.description").value("2026.12.24 · 클럽 · 공연 정보 KOPIS"));
    }

    @Test
    void 내리거나_사라진_공연과_형식이_틀린_공연_ID는_404다() throws Exception {
        Concert removed = saveConcert("내린 공연", LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 20), "공연장");
        jdbcTemplate.update("update concerts set catalog_status = 'REMOVED' where id = ?", removed.getId());
        Concert missing = saveConcert("사라진 공연", LocalDate.of(2026, 12, 20), LocalDate.of(2026, 12, 20), "공연장");
        missing.markDetailMissing(LocalDateTime.now());
        concertRepository.save(missing);

        preview("concerts", removed.getKopisId()).andExpect(status().isNotFound());
        preview("concerts", missing.getKopisId()).andExpect(status().isNotFound());
        preview("concerts", "PF" + SEQUENCE.incrementAndGet() % 1_000_000_000L).andExpect(status().isNotFound());
        preview("concerts", "pf123").andExpect(status().isNotFound());
    }

    @Test
    void 세트리스트는_아티스트_날짜_공연장_곡_수_출처를_돌려주고_연결된_아티스트_사진을_쓴다() throws Exception {
        String mbid = UUID.randomUUID().toString();
        Artist artist = new Artist(SEQUENCE.incrementAndGet(), "세트 가수");
        artist.recordMusicbrainzId(mbid, MbidSource.WIKIDATA, LocalDateTime.now());
        artist.applyFoundImage("Q2", "Live photo.jpg", "박사진", "CC BY 4.0",
                "https://creativecommons.org/licenses/by/4.0", LocalDateTime.now());
        artists.add(artistRepository.save(artist));
        String setlistId = newSetlistId();
        when(setlistFmClient.setlist(setlistId)).thenReturn(Optional.of(setlist(setlistId, mbid)));

        preview("setlists", setlistId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Silica Gel 세트리스트 · 2026.11.21"))
                .andExpect(jsonPath("$.description")
                        .value("Spotify O-EAST, Tokyo · 곡 3개 · 출처 setlist.fm · 사진: 박사진 · CC BY 4.0"))
                .andExpect(jsonPath("$.image")
                        .value("https://commons.wikimedia.org/wiki/Special:FilePath/Live%20photo.jpg?width=600"))
                .andExpect(jsonPath("$.path").value("/setlists/" + setlistId));
    }

    @Test
    void 연결된_아티스트가_없는_세트리스트는_이미지_없이_돌려준다() throws Exception {
        String setlistId = newSetlistId();
        when(setlistFmClient.setlist(setlistId))
                .thenReturn(Optional.of(setlist(setlistId, UUID.randomUUID().toString())));

        preview("setlists", setlistId)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value("Spotify O-EAST, Tokyo · 곡 3개 · 출처 setlist.fm"))
                .andExpect(jsonPath("$.image").value(nullValue()));
    }

    @Test
    void 없는_세트리스트와_setlist_fm_장애와_형식이_틀린_ID는_404다() throws Exception {
        String missing = newSetlistId();
        String failing = newSetlistId();
        when(setlistFmClient.setlist(missing)).thenReturn(Optional.empty());
        when(setlistFmClient.setlist(failing)).thenThrow(new ResourceAccessException("timeout"));

        preview("setlists", missing).andExpect(status().isNotFound());
        preview("setlists", failing).andExpect(status().isNotFound());
        preview("setlists", "XYZ").andExpect(status().isNotFound());
    }

    @Test
    void setlist_fm_키가_없으면_부르지_않고_404다() throws Exception {
        when(setlistFmClient.configured()).thenReturn(false);

        preview("setlists", newSetlistId()).andExpect(status().isNotFound());
        verify(setlistFmClient, never()).setlist(anyString());
    }

    @Test
    void 같은_대상은_10분_동안_캐시된_응답을_돌려준다() throws Exception {
        Song song = saveSong("처음 제목", "가수", 2018, null);
        preview("songs", song.getItunesTrackId()).andExpect(jsonPath("$.title").value("처음 제목 · 가수"));

        song.setTitle("바뀐 제목");
        songRepository.save(song);

        preview("songs", song.getItunesTrackId()).andExpect(jsonPath("$.title").value("처음 제목 · 가수"));
    }

    @Test
    void 같은_IP가_분당_120회를_넘기면_429와_Retry_After를_받는다() throws Exception {
        String ip = uniqueIp();
        for (int attempt = 0; attempt < 120; attempt++) {
            mockMvc.perform(get("/api/og/songs/1").header(IP_HEADER, ip)).andExpect(status().isNotFound());
        }

        mockMvc.perform(get("/api/og/songs/1").header(IP_HEADER, ip))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("TOO_MANY_REQUESTS"))
                .andExpect(header().exists(HttpHeaders.RETRY_AFTER));
        mockMvc.perform(get("/api/og/songs/1").header(IP_HEADER, uniqueIp())).andExpect(status().isNotFound());
    }

    private ResultActions preview(String kind, long id) throws Exception {
        return mockMvc.perform(get("/api/og/{kind}/{id}", kind, id).header(IP_HEADER, uniqueIp()));
    }

    private ResultActions preview(String kind, String id) throws Exception {
        return mockMvc.perform(get("/api/og/{kind}/{id}", kind, id).header(IP_HEADER, uniqueIp()));
    }

    private Post savePost(User author, String title, String content, Song song, int comments) {
        Post post = new Post();
        post.setUser(author);
        post.setTitle(title);
        post.setContent(content);
        post.setSong(song);
        for (int i = 0; i < comments; i++) {
            post.increaseCommentCount();
        }
        Post saved = postRepository.save(post);
        posts.add(saved);
        return saved;
    }

    private Concert saveConcert(String title, LocalDate start, LocalDate end, String venueName) {
        ConcertListing listing = new ConcertListing(title, "대중음악", start, end, venueName, "서울특별시",
                "https://www.kopis.or.kr/upload/poster.gif", false);
        Concert concert = concertRepository.save(
                new Concert("PF" + SEQUENCE.incrementAndGet() % 1_000_000_000L, listing, LocalDateTime.now()));
        concerts.add(concert);
        return concert;
    }

    // 캐시가 세트리스트 ID 단위라 테스트마다 새 ID
    private static String newSetlistId() {
        return String.format("%010x", SEQUENCE.incrementAndGet() & 0xFFFFFFFFFFL);
    }

    private static SetlistFmResponse.Setlist setlist(String setlistId, String mbid) {
        SetlistFmResponse.SongSet main = new SetlistFmResponse.SongSet(null, null, List.of(
                new SetlistFmResponse.Song("Crybaby", null, null, null, null),
                new SetlistFmResponse.Song("Desert Eagle", null, null, null, null)));
        SetlistFmResponse.SongSet encore = new SetlistFmResponse.SongSet(null, 1, List.of(
                new SetlistFmResponse.Song("NO PAIN", null, null, null, null)));
        return new SetlistFmResponse.Setlist(setlistId, "21-11-2026",
                new SetlistFmResponse.Artist(mbid, "Silica Gel", "https://www.setlist.fm/setlists/silica-gel.html"),
                new SetlistFmResponse.Venue("Spotify O-EAST",
                        new SetlistFmResponse.City("Tokyo", new SetlistFmResponse.Country("JP", "Japan"))),
                null, new SetlistFmResponse.Sets(List.of(main, encore)), null,
                "https://www.setlist.fm/setlist/silica-gel/2026/x.html");
    }

    private Song saveSong(String title, String artist, int releaseYear, String imageUrl) {
        Song song = new Song();
        song.setItunesTrackId(SEQUENCE.incrementAndGet());
        song.setTitle(title);
        song.setArtist(artist);
        song.setReleaseYear(releaseYear);
        song.setImageUrl(imageUrl);
        Song saved = songRepository.save(song);
        songs.add(saved);
        return saved;
    }

    private Album saveAlbum(String title, int releaseYear, String imageUrl) {
        Album album = new Album();
        album.setItunesCollectionId(SEQUENCE.incrementAndGet());
        album.setTitle(title);
        album.setArtist("앨범 가수");
        album.setReleaseYear(releaseYear);
        album.setImageUrl(imageUrl);
        Album saved = albumRepository.save(album);
        albums.add(saved);
        return saved;
    }

    private User saveUser(String prefix) {
        User user = userRepository.save(new User(prefix + SEQUENCE.incrementAndGet(), "encoded"));
        users.add(user);
        // 아이디에 번호가 붙으므로 기대값을 만들기 쉽게 번호를 아이디 끝에 맞춤
        user.setUsername(prefix + user.getId());
        return userRepository.save(user);
    }

    private Review saveReview(User user, Song song, String rating, String comment) {
        Review review = new Review();
        review.setUser(user);
        review.setSong(song);
        review.setRating(new BigDecimal(rating));
        review.setComment(comment);
        Review saved = reviewRepository.save(review);
        reviews.add(saved);
        return saved;
    }

    private MusicList saveList(User owner, String title, String description, Song... listed) {
        MusicList list = musicListRepository.save(new MusicList(owner, title, description, false));
        lists.add(list);
        int position = 1;
        for (Song song : listed) {
            items.add(musicListItemRepository.save(MusicListItem.ofSong(list, position++, song, null)));
        }
        list.changeItemCount(listed.length);
        return musicListRepository.save(list);
    }
}
