package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

// 위키데이터에서 읽은 멤버·소속 그룹·레이블. 수집할 때마다 아티스트 단위로 통째 교체
@Entity
@Getter
@NoArgsConstructor
@Table(name = "artist_relations")
public class ArtistRelation {

    public static final int MAX_NAME_LENGTH = 255;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "artist_id", nullable = false)
    private Artist artist;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ArtistRelationType relation;

    @Column(nullable = false)
    private short position;

    @Column(nullable = false, length = MAX_NAME_LENGTH)
    private String name;

    @Column(name = "wikidata_id", nullable = false, length = 32)
    private String wikidataId;

    // 대상 항목에 Apple Music 아티스트 ID(P2850)가 있으면 아티스트 화면으로 연결
    @Column(name = "itunes_artist_id")
    private Long itunesArtistId;

    public ArtistRelation(Artist artist, ArtistRelationType relation, short position, String name, String wikidataId,
            Long itunesArtistId) {
        this.artist = artist;
        this.relation = relation;
        this.position = position;
        this.name = name;
        this.wikidataId = wikidataId;
        this.itunesArtistId = itunesArtistId;
    }
}
