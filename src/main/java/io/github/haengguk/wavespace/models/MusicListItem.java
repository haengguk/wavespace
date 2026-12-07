package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Getter
@NoArgsConstructor
@Table(name = "list_items")
public class MusicListItem {

    public static final int MAX_NOTE_LENGTH = 300;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "list_id", nullable = false)
    private MusicList list;

    @Column(nullable = false)
    private int position;

    // song·album·artist 중 정확히 하나만 채움
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "song_id")
    private Song song;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "album_id")
    private Album album;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "artist_id")
    private Artist artist;

    @Column(length = MAX_NOTE_LENGTH)
    private String note;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    private MusicListItem(MusicList list, int position, Song song, Album album, Artist artist, String note) {
        this.list = list;
        this.position = position;
        this.song = song;
        this.album = album;
        this.artist = artist;
        this.note = note;
    }

    public static MusicListItem ofSong(MusicList list, int position, Song song, String note) {
        return new MusicListItem(list, position, song, null, null, note);
    }

    public static MusicListItem ofAlbum(MusicList list, int position, Album album, String note) {
        return new MusicListItem(list, position, null, album, null, note);
    }

    public static MusicListItem ofArtist(MusicList list, int position, Artist artist, String note) {
        return new MusicListItem(list, position, null, null, artist, note);
    }

    public void moveTo(int position, String note) {
        this.position = position;
        this.note = note;
    }
}
