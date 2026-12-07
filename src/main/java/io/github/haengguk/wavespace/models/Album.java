package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "albums")
public class Album {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private Long itunesCollectionId;

    @Column(nullable = false)
    private String title;

    private String artist;
    private Long itunesArtistId;
    // Apple CDN 주소 그대로 저장. 자체 복사와 변형 금지
    private String imageUrl;
    private String genre;
    private Integer releaseYear;
    // 날짜를 모르는 옛 행은 null. releaseYear는 계속 함께 채움
    private LocalDate releaseDate;
    @Enumerated(EnumType.STRING)
    @Column(length = 8)
    private RecordType recordType;
    private Integer trackCount;
    @Column(length = 512)
    private String storeUrl;
    @Column(length = 2)
    private String storeCountry;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private CatalogStatus catalogStatus = CatalogStatus.ACTIVE;
    private LocalDateTime metadataCheckedAt;

    @Column(nullable = false)
    @Setter(AccessLevel.NONE)
    private int reviewCount = 0;

    @Column(nullable = false)
    @Setter(AccessLevel.NONE)
    private double averageRating = 0.0;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public boolean isActive() {
        return catalogStatus == CatalogStatus.ACTIVE;
    }

    // Apple 자산은 스토어에 있는 앨범에서만 사용
    public String visibleImageUrl() {
        return isActive() ? imageUrl : null;
    }

    public String visibleStoreUrl() {
        return isActive() ? storeUrl : null;
    }

    // 채우기 배치 전용. 다른 메타데이터는 건드리지 않고 비어 있는 발매 정보만 보충
    public void fillRelease(Album fresh, LocalDateTime checkedAt) {
        if (releaseDate == null) {
            releaseDate = fresh.releaseDate;
        }
        if (recordType == null) {
            recordType = fresh.recordType;
        }
        if (releaseYear == null) {
            releaseYear = fresh.releaseYear;
        }
        metadataCheckedAt = checkedAt;
    }

    // 평균 평점은 소수점 첫째 자리까지만 저장
    public void applyReviewStats(long reviewCount, Double averageRating) {
        this.reviewCount = (int) reviewCount;
        this.averageRating = averageRating != null ? Math.round(averageRating * 10.0) / 10.0 : 0.0;
    }
}
