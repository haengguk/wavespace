package io.github.haengguk.wavespace.models;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@Table(name = "songs")
public class Song {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true)
    private Long itunesTrackId; // iTunes에서 제공하는 곡 고유 ID

    private String artist;
    private String title;
    private String album;
    private String imageUrl;
    private String genre;
    private int releaseYear;
    // 재생 시간을 모르는 곡(기존 저장 곡 포함)은 null
    private Integer durationMs;

    // 아티스트·앨범을 이름 대신 ID로 묶기 위한 iTunes ID. 아직 채우지 못한 기존 곡은 null
    private Long itunesArtistId;
    private Long itunesCollectionId;
    // Apple 배지가 연결하는 스토어 곡 페이지
    @Column(length = 512)
    private String storeUrl;
    // 곡을 가져온 스토어. KR 전용 곡을 다시 조회할 때 쓴다.
    @Column(length = 2)
    private String storeCountry;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private CatalogStatus catalogStatus = CatalogStatus.ACTIVE;
    private LocalDateTime metadataCheckedAt;
    // 같은 곡의 다른 판 묶음(기준 곡의 번호). 혼자인 곡은 null.
    // 곡 정보를 저장하다 묶음을 덮어쓰지 않도록 읽기만 하고, 값은 SongVersionRepository가 저장
    @Column(name = "version_group_id", insertable = false, updatable = false)
    @Setter(AccessLevel.NONE)
    private Long versionGroupId;
    @Column(nullable = false)
    @Setter(AccessLevel.NONE)
    private int likeCount = 0;

    @Column(nullable = false)
    @Setter(AccessLevel.NONE)
    private double averageRating = 0.0;

    @Column(nullable = false)
    @Setter(AccessLevel.NONE)
    private int reviewCount = 0;

    // 같은 곡의 판끼리 같은 값. 혼자인 곡은 자기 번호
    public Long versionKey() {
        return versionGroupId == null ? id : versionGroupId;
    }

    public boolean isActive() {
        return catalogStatus == CatalogStatus.ACTIVE;
    }

    // Apple 자산은 스토어에 있는 곡에서만 쓴다. 내려간 곡은 이미지를 숨긴다.
    public String visibleImageUrl() {
        return isActive() ? imageUrl : null;
    }

    // 재검증 결과 반영. 리뷰·좋아요 통계는 건드리지 않고, 요청으로 내린 곡은 되살리지 않는다.
    // 응답에 빠진 값은 기존 값을 지우지 않고 남긴다.
    public void applyCatalogMetadata(Song fresh, LocalDateTime checkedAt) {
        this.title = fresh.title != null ? fresh.title : this.title;
        this.artist = fresh.artist != null ? fresh.artist : this.artist;
        this.album = fresh.album != null ? fresh.album : this.album;
        this.imageUrl = fresh.imageUrl != null ? fresh.imageUrl : this.imageUrl;
        this.genre = fresh.genre != null ? fresh.genre : this.genre;
        this.releaseYear = fresh.releaseYear != 0 ? fresh.releaseYear : this.releaseYear;
        this.durationMs = fresh.durationMs != null ? fresh.durationMs : this.durationMs;
        this.itunesArtistId = fresh.itunesArtistId != null ? fresh.itunesArtistId : this.itunesArtistId;
        this.itunesCollectionId = fresh.itunesCollectionId != null ? fresh.itunesCollectionId : this.itunesCollectionId;
        this.storeUrl = fresh.storeUrl != null ? fresh.storeUrl : this.storeUrl;
        this.storeCountry = fresh.storeCountry != null ? fresh.storeCountry : this.storeCountry;
        this.metadataCheckedAt = checkedAt;
        if (catalogStatus != CatalogStatus.REMOVED) {
            this.catalogStatus = CatalogStatus.ACTIVE;
        }
    }

    public void markUnavailable(LocalDateTime checkedAt) {
        if (catalogStatus != CatalogStatus.REMOVED) {
            this.catalogStatus = CatalogStatus.UNAVAILABLE;
        }
        this.metadataCheckedAt = checkedAt;
    }

    public void increaseLikeCount() {
        likeCount++;
    }

    public void decreaseLikeCount() {
        likeCount = Math.max(0, likeCount - 1);
    }

    // 평균 평점은 소수점 첫째 자리까지만 저장한다.
    public void applyReviewStats(long reviewCount, Double averageRating) {
        this.reviewCount = (int) reviewCount;
        this.averageRating = averageRating != null ? Math.round(averageRating * 10.0) / 10.0 : 0.0;
    }
}
