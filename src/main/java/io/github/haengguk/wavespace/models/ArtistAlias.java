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
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;

// 공연 출연진 매칭과 아티스트 이름 검색에 쓰는 이름
@Entity
@Getter
@NoArgsConstructor
@Table(name = "artist_aliases", uniqueConstraints = @UniqueConstraint(
        name = "uk_artist_aliases_normalized", columnNames = {"artist_id", "normalized"}))
public class ArtistAlias {

    public static final int MAX_LENGTH = 200;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "artist_id", nullable = false)
    private Artist artist;

    @Column(nullable = false, length = MAX_LENGTH)
    private String alias;

    @Column(nullable = false, length = MAX_LENGTH)
    private String normalized;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ArtistAliasSource source;

    public ArtistAlias(Artist artist, String alias, String normalized, ArtistAliasSource source) {
        this.artist = artist;
        this.alias = alias;
        this.normalized = normalized;
        this.source = source;
    }

    // 정규화 값이 같은 다른 표기로 교체. 유니크 키를 지키도록 삭제 후 삽입 대신 사용
    public void replace(String alias, ArtistAliasSource source) {
        this.alias = alias;
        this.source = source;
    }
}
