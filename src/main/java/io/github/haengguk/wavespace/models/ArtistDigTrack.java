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

// 디깅 후보로 쓰는 아티스트 대표곡 한 곡. position은 iTunes 응답 순서
@Entity
@Getter
@NoArgsConstructor
@Table(name = "artist_dig_tracks")
public class ArtistDigTrack {

    // ck_artist_dig_tracks_position 상한
    public static final int MAX_POSITION = 10;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "artist_id", nullable = false)
    private Artist artist;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "song_id", nullable = false)
    private Song song;

    @Column(nullable = false)
    private short position;

    public ArtistDigTrack(Artist artist, Song song, short position) {
        this.artist = artist;
        this.song = song;
        this.position = position;
    }
}
