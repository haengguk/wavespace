package io.github.haengguk.wavespace.support;

import io.github.haengguk.wavespace.models.AppleSubgenre;
import io.github.haengguk.wavespace.models.User;
import io.github.haengguk.wavespace.repositories.UserRepository;
import io.github.haengguk.wavespace.services.catalog.ArtistNames;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.IntStream;

// 디깅 카드 테스트용 데이터 생성기. 이름과 제목을 영문으로 만들어, 따로 정한 장르나 레이블이 있을 때만 국내 아티스트가 됨
public class DigFixture {

    private static final AtomicLong IDS = new AtomicLong(System.nanoTime() % 1_000_000_000L * 1_000 + 700);
    // 화면 이름이 없어 같은 장르로 이어지지 않는 장르
    public static final String UNNAMED_GENRE = "Worldwide";

    private final JdbcTemplate jdbc;
    private final UserRepository userRepository;

    public DigFixture(JdbcTemplate jdbc, UserRepository userRepository) {
        this.jdbc = jdbc;
        this.userRepository = userRepository;
    }

    // id는 artists.id, itunesId는 iTunes 아티스트 ID, songId는 그 아티스트의 첫 곡
    public record TestArtist(long id, long itunesId, long songId) {
    }

    public long user(String prefix) {
        return userRepository.save(new User(prefix + "-" + IDS.incrementAndGet(), "encoded")).getId();
    }

    // 곡 하나가 대표곡으로 모인 아티스트
    public TestArtist artist(String name, String genre) {
        long itunesId = IDS.incrementAndGet();
        long id = jdbc.queryForObject("""
                INSERT INTO artists (itunes_artist_id, name, similar_status, dig_status, labels_checked_at)
                VALUES (?, ?, 'FOUND', 'FOUND', LOCALTIMESTAMP) RETURNING id
                """, Long.class, itunesId, name);
        long songId = song(itunesId, genre);
        digTrack(id, songId, 1);
        return new TestArtist(id, itunesId, songId);
    }

    public long song(long itunesArtistId, String genre) {
        long trackId = IDS.incrementAndGet();
        return jdbc.queryForObject("""
                INSERT INTO songs (itunes_track_id, title, artist, itunes_artist_id, release_year, like_count,
                                   average_rating, review_count, genre)
                VALUES (?, ?, ?, ?, 2020, 0, 0, 0, ?) RETURNING id
                """, Long.class, trackId, "Song " + trackId, "Artist " + itunesArtistId, itunesArtistId, genre);
    }

    public void digTrack(long artistId, long songId, int position) {
        jdbc.update("INSERT INTO artist_dig_tracks (artist_id, song_id, position) VALUES (?, ?, ?)", artistId, songId,
                position);
    }

    // 시드와 1번째부터 이어진, 대표곡이 하나씩 있는 해외 아티스트들
    public List<TestArtist> similar(TestArtist seed, int count) {
        return IntStream.rangeClosed(1, count).mapToObj(position -> {
            TestArtist similar = artist("Similar Artist", UNNAMED_GENRE);
            link(seed, similar, position);
            return similar;
        }).toList();
    }

    public void link(TestArtist seed, TestArtist similar, int position) {
        jdbc.update("""
                INSERT INTO artist_similars (artist_id, position, similar_mbid, similar_name, score, similar_artist_id)
                VALUES (?, ?, ?, 'Similar Artist', 50, ?)
                """, seed.id(), position, "mbid-" + similar.id(), similar.id());
    }

    public void label(TestArtist artist, String kind, String name) {
        jdbc.update("INSERT INTO artist_labels (artist_id, kind, name, normalized) VALUES (?, ?, ?, ?)", artist.id(),
                kind, name, ArtistNames.normalize(name));
    }

    public void subgenre(TestArtist artist, AppleSubgenre subgenre) {
        jdbc.update("INSERT INTO artist_subgenres (itunes_artist_id, subgenre_id, origin) VALUES (?, ?, 'FEED')",
                artist.itunesId(), subgenre.getId());
    }

    public void rate(long userId, TestArtist artist, int daysAgo) {
        rate(userId, artist.songId(), 9, daysAgo);
    }

    public void rate(long userId, long songId, int ratingHalf, int daysAgo) {
        jdbc.update("INSERT INTO reviews (user_id, song_id, rating_half, created_at, like_count) VALUES (?, ?, ?, ?, 0)",
                userId, songId, ratingHalf, Timestamp.valueOf(LocalDateTime.now().minusDays(daysAgo)));
    }

    public void save(long userId, TestArtist artist, int daysAgo) {
        judge(userId, artist.songId(), "SAVE", daysAgo);
    }

    public void judge(long userId, long songId, String action, int daysAgo) {
        Timestamp at = Timestamp.valueOf(LocalDateTime.now().minusDays(daysAgo));
        jdbc.update("INSERT INTO dig_feedback (user_id, song_id, action, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                userId, songId, action, at, at);
    }

    public void preferredGenre(long userId, String genre) {
        jdbc.update("INSERT INTO user_preferred_genres (user_id, genre) VALUES (?, ?)", userId, genre);
    }

    public void genreTop(String genre, long songId, int position) {
        jdbc.update("INSERT INTO genre_top_tracks (genre, position, song_id, fetched_at) VALUES (?, ?, ?, LOCALTIMESTAMP)",
                genre, position, songId);
    }

    // 다른 테스트가 남긴 곡이 같은 장르로 끼어들지 않도록 장르를 비움
    public void clearGenres(Collection<String> genres) {
        genres.forEach(genre -> jdbc.update("UPDATE songs SET genre = ? WHERE LOWER(genre) = LOWER(?)", UNNAMED_GENRE,
                genre));
    }

    public long trackIdOf(long songId) {
        return jdbc.queryForObject("SELECT itunes_track_id FROM songs WHERE id = ?", Long.class, songId);
    }
}
