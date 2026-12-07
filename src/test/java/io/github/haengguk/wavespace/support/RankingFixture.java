package io.github.haengguk.wavespace.support;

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

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

// 순위 테스트용 데이터 생성기. 만든 행만 정리해 다른 테스트의 데이터는 건드리지 않음.
public class RankingFixture {

    private static final AtomicLong SEQUENCE = new AtomicLong(System.nanoTime());

    private final UserRepository userRepository;
    private final SongRepository songRepository;
    private final AlbumRepository albumRepository;
    private final ReviewRepository reviewRepository;
    // 아티스트를 쓰지 않는 테스트는 null
    private final ArtistRepository artistRepository;

    private final List<User> users = new ArrayList<>();
    private final List<Song> songs = new ArrayList<>();
    private final List<Album> albums = new ArrayList<>();
    private final List<Review> reviews = new ArrayList<>();
    private final List<Artist> artists = new ArrayList<>();

    public RankingFixture(UserRepository userRepository, SongRepository songRepository,
            AlbumRepository albumRepository, ReviewRepository reviewRepository) {
        this(userRepository, songRepository, albumRepository, reviewRepository, null);
    }

    public RankingFixture(UserRepository userRepository, SongRepository songRepository,
            AlbumRepository albumRepository, ReviewRepository reviewRepository, ArtistRepository artistRepository) {
        this.userRepository = userRepository;
        this.songRepository = songRepository;
        this.albumRepository = albumRepository;
        this.reviewRepository = reviewRepository;
        this.artistRepository = artistRepository;
    }

    public Artist artist(String name) {
        Artist artist = artistRepository.save(new Artist(SEQUENCE.incrementAndGet(), name));
        artists.add(artist);
        return artist;
    }

    public List<Review> rate(Artist artist, List<User> raters, double... ratings) {
        List<Review> created = new ArrayList<>();
        for (int index = 0; index < ratings.length; index++) {
            Review review = new Review();
            review.setArtist(artist);
            review.setUser(raters.get(index));
            review.setRating(BigDecimal.valueOf(ratings[index]));
            created.add(review);
        }
        return save(created);
    }

    public List<User> users(int count) {
        List<User> created = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            created.add(new User("ranking-" + SEQUENCE.incrementAndGet(), "encoded"));
        }
        userRepository.saveAll(created);
        users.addAll(created);
        return created;
    }

    public Album album(Integer releaseYear, String genre, CatalogStatus status) {
        Album album = newAlbum(releaseYear, genre, status);
        albumRepository.save(album);
        albums.add(album);
        return album;
    }

    public List<Album> albums(int count, Integer releaseYear) {
        List<Album> created = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            created.add(newAlbum(releaseYear, "Rock", CatalogStatus.ACTIVE));
        }
        albumRepository.saveAll(created);
        albums.addAll(created);
        return created;
    }

    public Song song(String title, String artist, int releaseYear, String genre, CatalogStatus status) {
        Song song = newSong(title, artist, releaseYear, genre, status);
        songRepository.save(song);
        songs.add(song);
        return song;
    }

    public List<Song> songs(int count, int releaseYear) {
        List<Song> created = new ArrayList<>();
        for (int index = 0; index < count; index++) {
            created.add(newSong("곡 " + SEQUENCE.incrementAndGet(), "가수 " + index, releaseYear, "Rock",
                    CatalogStatus.ACTIVE));
        }
        songRepository.saveAll(created);
        songs.addAll(created);
        return created;
    }

    // 사용자 i가 ratings[i]점을 줌
    public List<Review> rate(Album album, List<User> raters, double... ratings) {
        List<Review> created = new ArrayList<>();
        for (int index = 0; index < ratings.length; index++) {
            Review review = new Review();
            review.setAlbum(album);
            review.setUser(raters.get(index));
            review.setRating(BigDecimal.valueOf(ratings[index]));
            created.add(review);
        }
        return save(created);
    }

    public List<Review> rate(Song song, List<User> raters, double... ratings) {
        List<Review> created = new ArrayList<>();
        for (int index = 0; index < ratings.length; index++) {
            Review review = new Review();
            review.setSong(song);
            review.setUser(raters.get(index));
            review.setRating(BigDecimal.valueOf(ratings[index]));
            created.add(review);
        }
        return save(created);
    }

    // 같은 점수를 count명이 줌
    public List<Review> rateRepeatedly(Album album, List<User> raters, int count, double rating) {
        double[] ratings = new double[count];
        Arrays.fill(ratings, rating);
        return rate(album, raters, ratings);
    }

    public List<Review> rateRepeatedly(Artist artist, List<User> raters, int count, double rating) {
        double[] ratings = new double[count];
        Arrays.fill(ratings, rating);
        return rate(artist, raters, ratings);
    }

    public void markDeleted(Review review) {
        review.markDeleted();
        reviewRepository.save(review);
    }

    public void cleanUp() {
        reviewRepository.deleteAllInBatch(reviews);
        if (!artists.isEmpty()) {
            artistRepository.deleteAllInBatch(artists);
        }
        albumRepository.deleteAllInBatch(albums);
        songRepository.deleteAllInBatch(songs);
        userRepository.deleteAllInBatch(users);
        reviews.clear();
        artists.clear();
        albums.clear();
        songs.clear();
        users.clear();
    }

    private List<Review> save(List<Review> created) {
        reviewRepository.saveAll(created);
        reviews.addAll(created);
        return created;
    }

    private Album newAlbum(Integer releaseYear, String genre, CatalogStatus status) {
        long sequence = SEQUENCE.incrementAndGet();
        Album album = new Album();
        album.setItunesCollectionId(sequence);
        album.setTitle("순위 앨범 " + sequence);
        album.setArtist("가수");
        album.setImageUrl("https://example.invalid/album/" + sequence + ".jpg");
        album.setGenre(genre);
        album.setReleaseYear(releaseYear);
        album.setCatalogStatus(status);
        return album;
    }

    private Song newSong(String title, String artist, int releaseYear, String genre, CatalogStatus status) {
        long sequence = SEQUENCE.incrementAndGet();
        Song song = new Song();
        song.setItunesTrackId(sequence);
        song.setTitle(title);
        song.setArtist(artist);
        song.setGenre(genre);
        song.setReleaseYear(releaseYear);
        song.setCatalogStatus(status);
        return song;
    }
}
