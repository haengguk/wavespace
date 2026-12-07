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

// ListenBrainz가 준 비슷한 아티스트 한 명. similarArtist는 우리 아티스트로 연결됐을 때만 있음
@Entity
@Getter
@NoArgsConstructor
@Table(name = "artist_similars")
public class ArtistSimilar {

    public static final int MAX_NAME_LENGTH = 255;
    // ck_artist_similars_position 상한
    public static final int MAX_POSITION = 30;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "artist_id", nullable = false)
    private Artist artist;

    @Column(nullable = false)
    private short position;

    @Column(name = "similar_mbid", nullable = false, length = 36)
    private String similarMbid;

    @Column(name = "similar_name", nullable = false, length = MAX_NAME_LENGTH)
    private String similarName;

    @Column(nullable = false)
    private int score;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "similar_artist_id")
    private Artist similarArtist;

    public ArtistSimilar(Artist artist, short position, String similarMbid, String similarName, int score,
            Artist similarArtist) {
        this.artist = artist;
        this.position = position;
        this.similarMbid = similarMbid;
        this.similarName = similarName;
        this.score = score;
        this.similarArtist = similarArtist;
    }
}
