package io.github.haengguk.wavespace.controllers;

import io.github.haengguk.wavespace.config.CacheConfig;
import io.github.haengguk.wavespace.dto.RankingResponseDto;
import io.github.haengguk.wavespace.models.Album;
import io.github.haengguk.wavespace.models.Artist;
import io.github.haengguk.wavespace.models.CatalogStatus;
import io.github.haengguk.wavespace.models.Review;
import io.github.haengguk.wavespace.models.Song;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.AlbumRepository;
import io.github.haengguk.wavespace.repositories.ArtistRepository;
import io.github.haengguk.wavespace.repositories.ReviewRepository;
import io.github.haengguk.wavespace.repositories.SongRepository;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.RankingService;
import io.github.haengguk.wavespace.support.PostgreSqlIntegrationTest;
import io.github.haengguk.wavespace.support.RankingFixture;
import io.github.haengguk.wavespace.support.SongVersionFixture;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 연도 필터는 다른 테스트 데이터와 섞이지 않도록 이 클래스만 쓰는 연도(1900년대 초중반)로 데이터를 격리
@PostgreSqlIntegrationTest
class RankingApiIntegrationTests {

    private static final double GLOBAL_AVERAGE_TOLERANCE = 0.01;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private RankingService rankingService;
    @Autowired
    private CacheManager cacheManager;
    @Autowired
    private EntityManagerFactory entityManagerFactory;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private Clock clock;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private SongRepository songRepository;
    @Autowired
    private AlbumRepository albumRepository;
    @Autowired
    private ReviewRepository reviewRepository;
    @Autowired
    private ArtistRepository artistRepository;

    private RankingFixture fixture;

    @BeforeEach
    void setUp() {
        fixture = new RankingFixture(userRepository, songRepository, albumRepository, reviewRepository,
                artistRepository);
        cacheManager.getCache(CacheConfig.RANKINGS).clear();
    }

    @AfterEach
    void tearDown() {
        fixture.cleanUp();
        cacheManager.getCache(CacheConfig.RANKINGS).clear();
    }

    @Test
    void 평가가_적은_만점_평균보다_평가가_많은_높은_평균이_위에_온다() throws Exception {
        List<User> users = fixture.users(25);
        Album fewPerfect = fixture.album(1911, "Rock", CatalogStatus.ACTIVE);
        Album manyGood = fixture.album(1911, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(fewPerfect, users, 5.0, 5.0);
        fixture.rateRepeatedly(manyGood, users, 20, 4.5);
        // 전체 평균을 낮춰 사전 보정이 만점 쪽으로 끌리지 않게 함
        fixture.rateRepeatedly(fixture.album(1900, "Rock", CatalogStatus.ACTIVE), users, 25, 1.0);

        JsonNode body = rankings("type", "ALBUM", "year", "1911");

        assertThat(body.get("items")).hasSize(2);
        JsonNode first = body.get("items").get(0);
        JsonNode second = body.get("items").get(1);
        assertThat(first.get("itunesId").asLong()).isEqualTo(manyGood.getItunesCollectionId());
        assertThat(first.get("rank").asInt()).isEqualTo(1);
        assertThat(first.get("type").asText()).isEqualTo("ALBUM");
        assertThat(first.get("averageRating").asDouble()).isEqualTo(4.5);
        assertThat(first.get("ratingCount").asInt()).isEqualTo(20);
        assertThat(first.get("title").asText()).isEqualTo(manyGood.getTitle());
        assertThat(first.get("artist").asText()).isEqualTo("가수");
        assertThat(first.get("imageUrl").asText()).isEqualTo(manyGood.getImageUrl());
        assertThat(first.get("releaseYear").asInt()).isEqualTo(1911);
        assertThat(second.get("itunesId").asLong()).isEqualTo(fewPerfect.getItunesCollectionId());
        assertThat(second.get("rank").asInt()).isEqualTo(2);
        assertThat(second.get("averageRating").asDouble()).isEqualTo(5.0);
        assertThat(second.get("ratingCount").asInt()).isEqualTo(2);
        assertThat(body.get("minRatings").asInt()).isEqualTo(2);
        assertThat(body.get("priorWeight").asInt()).isEqualTo(3);
    }

    @Test
    void 최소_평가_수_미만인_대상은_순위에서_빠진다() throws Exception {
        List<User> users = fixture.users(3);
        Album single = fixture.album(1922, "Rock", CatalogStatus.ACTIVE);
        Album enough = fixture.album(1922, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(single, users, 5.0);
        fixture.rate(enough, users, 3.0, 3.5);
        Song singleSong = fixture.song("외톨이 곡", "가수", 1922, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(singleSong, users, 5.0);

        JsonNode albums = rankings("type", "ALBUM", "year", "1922");
        JsonNode songs = rankings("type", "SONG", "year", "1922");

        assertThat(itunesIds(albums)).containsExactly(enough.getItunesCollectionId());
        assertThat(albums.get("items").get(0).get("ratingCount").asInt()).isEqualTo(2);
        assertThat(songs.get("items")).isEmpty();
    }

    @Test
    void 연도와_연대_필터는_범위를_거르고_연도를_모르는_대상은_뺀다() throws Exception {
        List<User> users = fixture.users(2);
        Album early = fixture.album(1931, "Rock", CatalogStatus.ACTIVE);
        Album late = fixture.album(1938, "Rock", CatalogStatus.ACTIVE);
        Album nextDecade = fixture.album(1941, "Rock", CatalogStatus.ACTIVE);
        Album unknownYear = fixture.album(null, "Rock", CatalogStatus.ACTIVE);
        Album zeroYear = fixture.album(0, "Rock", CatalogStatus.ACTIVE);
        for (Album album : List.of(early, late, nextDecade, unknownYear, zeroYear)) {
            fixture.rate(album, users, 4.0, 4.0);
        }
        Song songInDecade = fixture.song("삼십년대 곡", "가수", 1935, "Rock", CatalogStatus.ACTIVE);
        Song songWithoutYear = fixture.song("연도 모르는 곡", "가수", 0, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(songInDecade, users, 4.0, 4.0);
        fixture.rate(songWithoutYear, users, 4.0, 4.0);

        assertThat(itunesIds(rankings("type", "ALBUM", "year", "1938")))
                .containsExactly(late.getItunesCollectionId());
        assertThat(itunesIds(rankings("type", "ALBUM", "decade", "1930")))
                .containsExactlyInAnyOrder(early.getItunesCollectionId(), late.getItunesCollectionId());
        assertThat(itunesIds(rankings("type", "ALBUM", "decade", "1940")))
                .containsExactly(nextDecade.getItunesCollectionId());
        assertThat(itunesIds(rankings("type", "SONG", "decade", "1930")))
                .containsExactly(songInDecade.getItunesTrackId());
    }

    @Test
    void 연도를_모르는_대상은_필터가_없을_때만_연도_없이_나온다() throws Exception {
        List<User> users = fixture.users(2);
        Album unknownYear = fixture.album(null, "Singer/Songwriter", CatalogStatus.ACTIVE);
        fixture.rate(unknownYear, users, 5.0, 5.0);

        JsonNode body = rankings("type", "ALBUM", "genre", "FOLK");

        JsonNode item = findByItunesId(body, unknownYear.getItunesCollectionId());
        assertThat(item.get("releaseYear").isNull()).isTrue();
    }

    @Test
    void 곡은_앨범과_장르를_앨범은_장르를_화면_이름으로_함께_준다() throws Exception {
        List<User> users = fixture.users(2);
        Song song = fixture.song("앨범이 있는 곡", "가수", 1943, "Hip-Hop/Rap", CatalogStatus.ACTIVE);
        song.setAlbum("수록 앨범");
        song.setItunesCollectionId(77L);
        songRepository.save(song);
        Song blues = fixture.song("묶이지 않는 장르", "가수", 1943, "Blues", CatalogStatus.ACTIVE);
        Album rock = fixture.album(1943, "HARD ROCK", CatalogStatus.ACTIVE);
        Album noGenre = fixture.album(1943, null, CatalogStatus.ACTIVE);
        fixture.rate(song, users, 4.0, 4.0);
        fixture.rate(blues, users, 4.0, 4.0);
        fixture.rate(rock, users, 4.0, 4.0);
        fixture.rate(noGenre, users, 4.0, 4.0);

        JsonNode songs = rankings("type", "SONG", "year", "1943");
        JsonNode item = itemOf(songs, song.getItunesTrackId());
        assertThat(item.get("album").asText()).isEqualTo("수록 앨범");
        assertThat(item.get("itunesCollectionId").asLong()).isEqualTo(77L);
        assertThat(item.get("genre").asText()).isEqualTo("힙합/랩");
        assertThat(itemOf(songs, blues.getItunesTrackId()).get("genre").asText()).isEqualTo("Blues");

        JsonNode albums = rankings("type", "ALBUM", "year", "1943");
        assertThat(itemOf(albums, rock.getItunesCollectionId()).get("genre").asText()).isEqualTo("록");
        assertThat(itemOf(albums, rock.getItunesCollectionId()).get("album").isNull()).isTrue();
        assertThat(itemOf(albums, noGenre.getItunesCollectionId()).get("genre").isNull()).isTrue();
    }

    @Test
    void 아티스트_장르는_등록된_곡에서_가장_많은_장르다() throws Exception {
        List<User> users = fixture.users(2);
        Artist artist = fixture.artist("장르가 있는 아티스트");
        Artist noSongs = fixture.artist("곡이 없는 아티스트");
        fixture.rate(artist, users, 5.0, 5.0);
        fixture.rate(noSongs, users, 5.0, 5.0);
        // 영문·한국 스토어 표기가 갈려도 같은 장르로 세고, 내려간 곡은 빼서 셈
        saveArtistSong(artist, "Rock", CatalogStatus.ACTIVE);
        saveArtistSong(artist, "록", CatalogStatus.ACTIVE);
        saveArtistSong(artist, "Jazz", CatalogStatus.ACTIVE);
        saveArtistSong(artist, "Jazz", CatalogStatus.REMOVED);
        saveArtistSong(artist, "Jazz", CatalogStatus.REMOVED);

        JsonNode body = rankings("type", "ARTIST");

        assertThat(itemOf(body, artist.getItunesArtistId()).get("genre").asText()).isEqualTo("록");
        assertThat(itemOf(body, noSongs.getItunesArtistId()).get("genre").isNull()).isTrue();
    }

    @Test
    void 장르_필터는_선호_장르_코드에_묶인_iTunes_장르만_남긴다() throws Exception {
        List<User> users = fixture.users(2);
        Album rock = fixture.album(1944, "Rock", CatalogStatus.ACTIVE);
        Album hardRock = fixture.album(1944, "HARD ROCK", CatalogStatus.ACTIVE);
        Album jazz = fixture.album(1944, "Jazz", CatalogStatus.ACTIVE);
        Album noGenre = fixture.album(1944, null, CatalogStatus.ACTIVE);
        for (Album album : List.of(rock, hardRock, jazz, noGenre)) {
            fixture.rate(album, users, 4.0, 4.0);
        }
        Song rockSong = fixture.song("록 곡", "가수", 1944, "Rock", CatalogStatus.ACTIVE);
        Song jazzSong = fixture.song("재즈 곡", "가수", 1944, "Jazz", CatalogStatus.ACTIVE);
        fixture.rate(rockSong, users, 4.0, 4.0);
        fixture.rate(jazzSong, users, 4.0, 4.0);

        assertThat(itunesIds(rankings("type", "ALBUM", "year", "1944", "genre", "ROCK")))
                .containsExactlyInAnyOrder(rock.getItunesCollectionId(), hardRock.getItunesCollectionId());
        assertThat(itunesIds(rankings("type", "ALBUM", "year", "1944", "genre", "JAZZ")))
                .containsExactly(jazz.getItunesCollectionId());
        assertThat(itunesIds(rankings("type", "SONG", "year", "1944", "genre", "JAZZ")))
                .containsExactly(jazzSong.getItunesTrackId());
        assertThat(itunesIds(rankings("type", "ALBUM", "year", "1944")))
                .hasSize(4);
    }

    @Test
    void 같은_곡의_다른_판은_하나로_묶고_평가가_많은_판을_대표로_둔다() throws Exception {
        List<User> users = fixture.users(3);
        Song album = fixture.song("Same Song", "Artist A", 1955, "Rock", CatalogStatus.ACTIVE);
        Song single = fixture.song("Same Song (Single Version)", "Artist A", 1955, "Rock", CatalogStatus.ACTIVE);
        Song other = fixture.song("Another Song", "Artist A", 1955, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(album, users, 4.0, 4.0, 4.0);
        fixture.rate(single, users, 5.0, 5.0);
        fixture.rate(other, users, 3.0, 3.0);

        JsonNode body = rankings("type", "SONG", "year", "1955");

        assertThat(itunesIds(body)).containsExactly(album.getItunesTrackId(), other.getItunesTrackId());
        assertThat(body.get("items").get(0).get("ratingCount").asInt()).isEqualTo(3);
        assertThat(body.get("items").get(0).get("type").asText()).isEqualTo("SONG");
        assertThat(body.get("items").get(1).get("rank").asInt()).isEqualTo(2);
    }

    @Test
    void 삭제된_리뷰와_스토어에서_내려간_대상은_순위와_평가_수에서_제외된다() throws Exception {
        List<User> users = fixture.users(3);
        Album counted = fixture.album(1966, "Rock", CatalogStatus.ACTIVE);
        List<Review> countedReviews = fixture.rate(counted, users, 4.0, 4.0, 1.0);
        fixture.markDeleted(countedReviews.get(2));
        Album fallsBelowMinimum = fixture.album(1966, "Rock", CatalogStatus.ACTIVE);
        List<Review> belowReviews = fixture.rate(fallsBelowMinimum, users, 5.0, 5.0);
        fixture.markDeleted(belowReviews.get(1));
        Album unavailable = fixture.album(1966, "Rock", CatalogStatus.UNAVAILABLE);
        Album removed = fixture.album(1966, "Rock", CatalogStatus.REMOVED);
        fixture.rate(unavailable, users, 5.0, 5.0);
        fixture.rate(removed, users, 5.0, 5.0);
        Song unavailableSong = fixture.song("내려간 곡", "가수", 1966, "Rock", CatalogStatus.UNAVAILABLE);
        fixture.rate(unavailableSong, users, 5.0, 5.0);

        JsonNode albums = rankings("type", "ALBUM", "year", "1966");
        JsonNode songs = rankings("type", "SONG", "year", "1966");

        assertThat(itunesIds(albums)).containsExactly(counted.getItunesCollectionId());
        assertThat(albums.get("items").get(0).get("ratingCount").asInt()).isEqualTo(2);
        assertThat(albums.get("items").get(0).get("averageRating").asDouble()).isEqualTo(4.0);
        assertThat(songs.get("items")).isEmpty();
    }

    @Test
    void 전체_평균은_필터와_무관하게_같은_종류_전체_평균이고_삭제와_비활성은_빠진다() throws Exception {
        List<User> users = fixture.users(3);
        Album filtered = fixture.album(1912, "Rock", CatalogStatus.ACTIVE);
        Album outsideFilter = fixture.album(1913, "Jazz", CatalogStatus.ACTIVE);
        fixture.rate(filtered, users, 5.0, 5.0);
        List<Review> outsideReviews = fixture.rate(outsideFilter, users, 1.0, 1.0, 3.0);
        fixture.markDeleted(outsideReviews.get(2));
        fixture.rate(fixture.album(1912, "Rock", CatalogStatus.UNAVAILABLE), users, 0.5, 0.5);
        Song song = fixture.song("전체 평균 곡", "가수", 1912, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(song, users, 2.0, 2.5);

        double albumAverage = oracleAverage("albums", "album_id");
        double songAverage = oracleAverage("songs", "song_id");
        JsonNode albums = rankings("type", "ALBUM", "year", "1912", "genre", "ROCK");
        JsonNode songs = rankings("type", "SONG", "year", "1912");

        assertThat(albums.get("globalAverage").asDouble()).isCloseTo(albumAverage, within(GLOBAL_AVERAGE_TOLERANCE));
        assertThat(songs.get("globalAverage").asDouble()).isCloseTo(songAverage, within(GLOBAL_AVERAGE_TOLERANCE));
        // 필터 안 대상만의 평균(5.0)이 아님
        assertThat(albums.get("globalAverage").asDouble()).isLessThan(5.0);
    }

    @Test
    void 순위는_100위까지만_나오고_페이지가_그_밖이면_빈_목록이다() throws Exception {
        List<User> users = fixture.users(2);
        List<Album> albums = fixture.albums(105, 1977);
        for (int index = 0; index < albums.size(); index++) {
            double rating = 0.5 + (index % 10) * 0.5;
            fixture.rate(albums.get(index), users, rating, rating);
        }
        List<Song> songs = fixture.songs(105, 1988);
        for (int index = 0; index < songs.size(); index++) {
            double rating = 0.5 + (index % 10) * 0.5;
            fixture.rate(songs.get(index), users, rating, rating);
        }

        JsonNode all = rankings("type", "ALBUM", "year", "1977", "size", "100");
        assertThat(all.get("items")).hasSize(100);
        assertThat(all.get("items").get(0).get("rank").asInt()).isEqualTo(1);
        assertThat(all.get("items").get(0).get("averageRating").asDouble()).isEqualTo(5.0);
        assertThat(all.get("items").get(99).get("rank").asInt()).isEqualTo(100);

        List<Integer> ranks = new ArrayList<>();
        for (String page : List.of("0", "1", "2")) {
            for (JsonNode item : rankings("type", "ALBUM", "year", "1977", "size", "50", "page", page).get("items")) {
                ranks.add(item.get("rank").asInt());
            }
        }
        assertThat(ranks).hasSize(100).first().isEqualTo(1);
        assertThat(ranks).last().isEqualTo(100);
        assertThat(rankings("type", "ALBUM", "year", "1977", "size", "30", "page", "3").get("items")).hasSize(10);
        assertThat(rankings("type", "ALBUM", "year", "1977", "size", "30", "page", "4").get("items")).isEmpty();
        assertThat(rankings("type", "ALBUM", "year", "1977", "size", "100", "page", "1").get("items")).isEmpty();

        assertThat(rankings("type", "SONG", "year", "1988", "size", "100").get("items")).hasSize(100);
        assertThat(rankings("type", "SONG", "year", "1988", "size", "100", "page", "1").get("items")).isEmpty();
    }

    @Test
    void 집계_한_번과_대상_정보_한_번이면_끝나고_같은_조건은_캐시에서_나온다() {
        List<User> users = fixture.users(2);
        for (int index = 0; index < 5; index++) {
            fixture.rate(fixture.album(1999, "Rock", CatalogStatus.ACTIVE), users, 4.0, 3.5);
            fixture.rate(fixture.song("쿼리 곡 " + index, "가수 " + index, 1999, "Rock", CatalogStatus.ACTIVE),
                    users, 4.0, 3.5);
        }
        Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);
        try {
            statistics.clear();
            RankingResponseDto albums = rankingService.getRankings("ALBUM", null, 1999, null, "ROCK", 0, 50);
            assertThat(albums.items()).hasSize(5);
            assertThat(statistics.getPrepareStatementCount()).isEqualTo(2);

            statistics.clear();
            RankingResponseDto songs = rankingService.getRankings("SONG", null, 1999, null, null, 0, 50);
            assertThat(songs.items()).hasSize(5);
            assertThat(statistics.getPrepareStatementCount()).isEqualTo(2);

            statistics.clear();
            rankingService.getRankings("ALBUM", null, 1999, null, "ROCK", 0, 50);
            rankingService.getRankings("ALBUM", null, 1999, null, "ROCK", 1, 2);
            rankingService.getRankings("SONG", null, 1999, null, null, 0, 10);
            assertThat(statistics.getPrepareStatementCount()).isZero();
        } finally {
            statistics.setStatisticsEnabled(false);
        }
    }

    @Test
    void 조건별로_캐시하므로_새_리뷰는_캐시가_비워질_때까지_반영되지_않는다() throws Exception {
        List<User> users = fixture.users(2);
        Album cached = fixture.album(2001, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(cached, users, 4.0, 4.0);
        assertThat(itunesIds(rankings("type", "ALBUM", "year", "2001"))).containsExactly(cached.getItunesCollectionId());

        Album added = fixture.album(2001, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(added, users, 5.0, 5.0);

        assertThat(itunesIds(rankings("type", "ALBUM", "year", "2001"))).containsExactly(cached.getItunesCollectionId());
        // 다른 조건은 별도 캐시 항목이라 새로 계산
        assertThat(itunesIds(rankings("type", "ALBUM", "decade", "2000"))).contains(added.getItunesCollectionId());

        cacheManager.getCache(CacheConfig.RANKINGS).clear();
        assertThat(itunesIds(rankings("type", "ALBUM", "year", "2001")))
                .containsExactly(added.getItunesCollectionId(), cached.getItunesCollectionId());
    }

    @Test
    void 아티스트_순위는_아티스트_직접_평가를_모으고_연도_장르_조건은_무시한다() throws Exception {
        List<User> users = fixture.users(20);
        Artist fewPerfect = fixture.artist("만점 둘");
        Artist manyGood = fixture.artist("높은 평균 여럿");
        Artist single = fixture.artist("평가 하나");
        fixture.rate(fewPerfect, users, 5.0, 5.0);
        fixture.rate(manyGood, users, 4.5, 4.5, 4.5, 4.5, 4.5, 4.5, 4.5, 4.5, 4.5, 4.5);
        fixture.rate(single, users, 5.0);
        // 전체 평균을 낮춰 사전 보정이 만점 쪽으로 끌리지 않게 함
        fixture.rateRepeatedly(fixture.artist("낮은 평균"), users, 20, 1.0);
        List<Long> mine = List.of(fewPerfect.getItunesArtistId(), manyGood.getItunesArtistId(),
                single.getItunesArtistId());

        JsonNode rating = rankings("type", "ARTIST");
        assertThat(itunesIds(rating)).filteredOn(mine::contains)
                .containsExactly(manyGood.getItunesArtistId(), fewPerfect.getItunesArtistId());
        JsonNode first = itemOf(rating, manyGood.getItunesArtistId());
        assertThat(first.get("type").asText()).isEqualTo("ARTIST");
        assertThat(first.get("title").asText()).isEqualTo("높은 평균 여럿");
        assertThat(first.get("artist").isNull()).isTrue();
        assertThat(first.get("imageUrl").isNull()).isTrue();
        assertThat(first.get("releaseYear").isNull()).isTrue();
        assertThat(first.get("averageRating").asDouble()).isEqualTo(4.5);
        assertThat(first.get("ratingCount").asInt()).isEqualTo(10);

        assertThat(itunesIds(rankings("type", "ARTIST", "sort", "popular"))).filteredOn(mine::contains)
                .containsExactly(manyGood.getItunesArtistId(), fewPerfect.getItunesArtistId(),
                        single.getItunesArtistId());
        assertThat(itunesIds(rankings("type", "ARTIST", "sort", "week"))).filteredOn(mine::contains)
                .containsExactly(manyGood.getItunesArtistId(), fewPerfect.getItunesArtistId(),
                        single.getItunesArtistId());
        assertThat(itunesIds(rankings("type", "ARTIST", "year", "1999", "genre", "ROCK")))
                .isEqualTo(itunesIds(rating));
    }

    @Test
    void 잘못된_조건은_400과_오류_응답_형식으로_거절한다() throws Exception {
        assertBadRequest(get("/api/rankings").param("type", "CONCERT"));
        assertBadRequest(get("/api/rankings").param("type", "album"));
        assertBadRequest(get("/api/rankings"));
        assertBadRequest(get("/api/rankings").param("type", "ALBUM").param("genre", "NOPE"));
        assertBadRequest(get("/api/rankings").param("type", "ALBUM").param("year", "2020").param("decade", "2010"));
        assertBadRequest(get("/api/rankings").param("type", "ALBUM").param("decade", "2015"));
        assertBadRequest(get("/api/rankings").param("type", "ALBUM").param("year", "1800"));
        assertBadRequest(get("/api/rankings").param("type", "ALBUM").param("year", "abc"));
        assertBadRequest(get("/api/rankings").param("type", "ALBUM").param("sort", "trending"));
        assertBadRequest(get("/api/rankings").param("type", "ALBUM").param("sort", "RATING"));
    }

    @Test
    void 비로그인도_조회할_수_있고_결과가_없어도_설정값과_평균을_돌려준다() throws Exception {
        mockMvc.perform(get("/api/rankings").param("type", "SONG").param("year", "1901"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isEmpty())
                .andExpect(jsonPath("$.sort").value("rating"))
                .andExpect(jsonPath("$.minRatings").value(2))
                .andExpect(jsonPath("$.priorWeight").value(3))
                .andExpect(jsonPath("$.globalAverage").isNumber());
    }

    @Test
    void 많이_평가된_순은_평가_수_다음_평균_순이고_평가_하나도_들어가며_정렬마다_따로_캐시한다() throws Exception {
        List<User> users = fixture.users(3);
        Album lowManyRatings = fixture.album(1914, "Rock", CatalogStatus.ACTIVE);
        Album fewPerfect = fixture.album(1914, "Rock", CatalogStatus.ACTIVE);
        Album midManyRatings = fixture.album(1914, "Rock", CatalogStatus.ACTIVE);
        Album single = fixture.album(1914, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(lowManyRatings, users, 2.0, 2.0, 2.0);
        fixture.rate(fewPerfect, users, 5.0, 5.0);
        fixture.rate(midManyRatings, users, 3.0, 3.0, 3.0);
        fixture.rate(single, users, 5.0);

        JsonNode rating = rankings("type", "ALBUM", "year", "1914");
        JsonNode popular = rankings("type", "ALBUM", "year", "1914", "sort", "popular");

        assertThat(itunesIds(rating)).doesNotContain(single.getItunesCollectionId());
        assertThat(rating.get("sort").asText()).isEqualTo("rating");
        assertThat(itunesIds(popular)).containsExactly(midManyRatings.getItunesCollectionId(),
                lowManyRatings.getItunesCollectionId(), fewPerfect.getItunesCollectionId(),
                single.getItunesCollectionId());
        assertThat(popular.get("sort").asText()).isEqualTo("popular");
        assertThat(popular.get("minRatings").asInt()).isEqualTo(1);
        assertThat(popular.get("items").get(0).get("rank").asInt()).isEqualTo(1);
        assertThat(popular.get("items").get(0).get("ratingCount").asInt()).isEqualTo(3);
        assertThat(popular.get("items").get(3).get("ratingCount").asInt()).isEqualTo(1);
        assertThat(popular.get("globalAverage").asDouble()).isEqualTo(rating.get("globalAverage").asDouble());
    }

    @Test
    void 이번_주_순은_최근_7일_평가만_세고_평균도_그_기간_값이며_전체_평균은_그대로다() throws Exception {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> users = fixture.users(6);
        Album recent = fixture.album(1915, "Rock", CatalogStatus.ACTIVE);
        Album mostlyOld = fixture.album(1915, "Rock", CatalogStatus.ACTIVE);
        Album onlyOld = fixture.album(1915, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(recent, users, 4.0, 3.0);
        List<Review> mostlyOldReviews = fixture.rate(mostlyOld, users, 1.0, 1.0, 1.0, 1.0, 1.0, 5.0);
        backdate(mostlyOldReviews.subList(0, 4), now.minusDays(8));
        // 경계 바로 안쪽은 셈
        backdate(mostlyOldReviews.subList(4, 5), now.minusDays(7).plusHours(1));
        backdate(fixture.rate(onlyOld, users, 5.0, 5.0), now.minusDays(7).minusMinutes(1));

        JsonNode week = rankings("type", "ALBUM", "year", "1915", "sort", "week");
        JsonNode rating = rankings("type", "ALBUM", "year", "1915");

        // 기간 안 평가 수가 같으면 기간 평균이 높은 쪽(3.5 > 3.0)이 위
        assertThat(itunesIds(week)).containsExactly(recent.getItunesCollectionId(),
                mostlyOld.getItunesCollectionId());
        JsonNode first = week.get("items").get(0);
        assertThat(first.get("ratingCount").asInt()).isEqualTo(2);
        assertThat(first.get("averageRating").asDouble()).isEqualTo(3.5);
        JsonNode second = week.get("items").get(1);
        assertThat(second.get("ratingCount").asInt()).isEqualTo(2);
        assertThat(second.get("averageRating").asDouble()).isEqualTo(3.0);
        assertThat(week.get("sort").asText()).isEqualTo("week");
        assertThat(week.get("globalAverage").asDouble()).isEqualTo(rating.get("globalAverage").asDouble());
        assertThat(findByItunesId(rating, mostlyOld.getItunesCollectionId()).get("ratingCount").asInt())
                .isEqualTo(6);
    }

    @Test
    void 곡의_이번_주_순도_다른_판을_묶고_연도_필터를_적용한다() throws Exception {
        LocalDateTime now = LocalDateTime.now(clock);
        List<User> users = fixture.users(3);
        Song album = fixture.song("Weekly Song", "Artist W", 1916, "Rock", CatalogStatus.ACTIVE);
        Song single = fixture.song("Weekly Song (Single Version)", "Artist W", 1916, "Rock", CatalogStatus.ACTIVE);
        Song other = fixture.song("Weekly Other", "Artist W", 1916, "Rock", CatalogStatus.ACTIVE);
        Song otherYear = fixture.song("Weekly Elsewhere", "Artist W", 1917, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(album, users, 4.0, 4.0, 4.0);
        fixture.rate(single, users, 5.0);
        backdate(fixture.rate(other, users, 3.0, 3.0, 3.0).subList(0, 2), now.minusDays(10));
        fixture.rate(otherYear, users, 5.0, 5.0, 5.0);

        JsonNode week = rankings("type", "SONG", "year", "1916", "sort", "week");

        assertThat(itunesIds(week)).containsExactly(album.getItunesTrackId(), other.getItunesTrackId());
        assertThat(week.get("items").get(0).get("ratingCount").asInt()).isEqualTo(3);
        assertThat(week.get("items").get(1).get("ratingCount").asInt()).isEqualTo(1);
        assertThat(week.get("items").get(1).get("rank").asInt()).isEqualTo(2);
    }

    // 나라마다 번호만 다른 같은 곡. 한 판만으로는 최소 평가 수를 넘지 못해도 합치면 순위에 오름
    @Test
    void 같은_곡의_두_판에_한_명씩_평가하면_합쳐서_먼저_저장된_판으로_한_번만_나온다() throws Exception {
        List<User> users = fixture.users(2);
        Song korean = fixture.song("Heavy Serenade", "NMIXX", 1926, "K-Pop", CatalogStatus.ACTIVE);
        Song american = fixture.song("Heavy Serenade", "NMIXX", 1926, "K-Pop", CatalogStatus.ACTIVE);
        fixture.rate(korean, users.subList(0, 1), 4.0);
        fixture.rate(american, users.subList(1, 2), 5.0);
        SongVersionFixture.group(jdbcTemplate, korean, american);

        for (String sort : List.of("rating", "popular", "week")) {
            JsonNode body = rankings("type", "SONG", "year", "1926", "sort", sort);

            assertThat(itunesIds(body)).containsExactly(korean.getItunesTrackId());
            assertThat(body.get("items").get(0).get("ratingCount").asInt()).isEqualTo(2);
            assertThat(body.get("items").get(0).get("averageRating").asDouble()).isEqualTo(4.5);
        }
    }

    @Test
    void 먼저_저장된_판이_스토어에서_내려가면_남은_판으로_나오고_모두_내려가면_빠진다() throws Exception {
        List<User> users = fixture.users(2);
        Song gone = fixture.song("Left Song", "Artist L", 1927, "Rock", CatalogStatus.UNAVAILABLE);
        Song left = fixture.song("Left Song", "Artist L", 1927, "Rock", CatalogStatus.ACTIVE);
        fixture.rate(gone, users.subList(0, 1), 4.0);
        fixture.rate(left, users.subList(1, 2), 5.0);
        Song allGone = fixture.song("Gone Song", "Artist L", 1927, "Rock", CatalogStatus.UNAVAILABLE);
        Song alsoGone = fixture.song("Gone Song", "Artist L", 1927, "Rock", CatalogStatus.REMOVED);
        fixture.rate(allGone, users.subList(0, 1), 5.0);
        fixture.rate(alsoGone, users.subList(1, 2), 5.0);
        SongVersionFixture.group(jdbcTemplate, gone, left);
        SongVersionFixture.group(jdbcTemplate, allGone, alsoGone);

        JsonNode body = rankings("type", "SONG", "year", "1927");

        assertThat(itunesIds(body)).containsExactly(left.getItunesTrackId());
        assertThat(body.get("items").get(0).get("ratingCount").asInt()).isEqualTo(2);
    }

    private void assertBadRequest(MockHttpServletRequestBuilder request) throws Exception {
        mockMvc.perform(request)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.message").isString());
    }

    private void saveArtistSong(Artist artist, String genre, CatalogStatus status) {
        Song song = fixture.song("아티스트 곡", artist.getName(), 1943, genre, status);
        song.setItunesArtistId(artist.getItunesArtistId());
        songRepository.save(song);
    }

    // 작성 시각은 저장 시점으로만 정해져 SQL로 직접 변경
    private void backdate(List<Review> reviews, LocalDateTime createdAt) {
        for (Review review : reviews) {
            jdbcTemplate.update("update reviews set created_at = ? where id = ?", createdAt, review.getId());
        }
    }

    private double oracleAverage(String targetTable, String targetColumn) {
        return jdbcTemplate.queryForObject("""
                select cast(coalesce(avg(r.rating_half) / 2.0, 0) as double precision)
                from reviews r join %s t on t.id = r.%s
                where r.deleted_at is null and t.catalog_status = 'ACTIVE'
                """.formatted(targetTable, targetColumn), Double.class);
    }

    private JsonNode rankings(String... queryPairs) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/rankings");
        for (int index = 0; index < queryPairs.length; index += 2) {
            request.param(queryPairs[index], queryPairs[index + 1]);
        }
        String content = mockMvc.perform(request)
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(content);
    }

    private JsonNode itemOf(JsonNode body, long itunesId) {
        for (JsonNode item : body.get("items")) {
            if (item.get("itunesId").asLong() == itunesId) {
                return item;
            }
        }
        throw new AssertionError("순위에 " + itunesId + "가 없음");
    }

    private List<Long> itunesIds(JsonNode body) {
        List<Long> ids = new ArrayList<>();
        for (JsonNode item : body.get("items")) {
            ids.add(item.get("itunesId").asLong());
        }
        return ids;
    }

    private JsonNode findByItunesId(JsonNode body, long itunesId) {
        for (JsonNode item : body.get("items")) {
            if (item.get("itunesId").asLong() == itunesId) {
                return item;
            }
        }
        throw new AssertionError("순위에 없는 대상: " + itunesId);
    }
}
