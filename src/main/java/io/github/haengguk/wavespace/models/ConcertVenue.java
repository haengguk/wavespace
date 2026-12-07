package io.github.haengguk.wavespace.models;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

// KOPIS 공연시설. 같은 시설의 여러 공연장(관)은 구분하지 않음
@Entity
@Getter
@NoArgsConstructor
@Table(name = "concert_venues")
public class ConcertVenue {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 16)
    private String kopisFacilityId;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(length = 300)
    private String address;

    @Column(precision = 9, scale = 6)
    private BigDecimal latitude;

    @Column(precision = 9, scale = 6)
    private BigDecimal longitude;

    @Column(length = 512)
    private String homepageUrl;

    @Column(nullable = false)
    private LocalDateTime fetchedAt;

    public ConcertVenue(String kopisFacilityId, String name, LocalDateTime fetchedAt) {
        this.kopisFacilityId = kopisFacilityId;
        this.name = Texts.limit(name, 200);
        this.fetchedAt = fetchedAt;
    }

    // 좌표는 위도·경도가 함께 있을 때만 저장
    public void update(String name, String address, BigDecimal latitude, BigDecimal longitude, String homepageUrl,
            LocalDateTime fetchedAt) {
        this.name = Texts.limit(name, 200);
        this.address = Texts.limit(address, 300);
        boolean located = latitude != null && longitude != null;
        this.latitude = located ? latitude : null;
        this.longitude = located ? longitude : null;
        this.homepageUrl = homepageUrl == null || homepageUrl.length() > 512 ? null : homepageUrl;
        this.fetchedAt = fetchedAt;
    }
}
