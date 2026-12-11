package io.github.haengguk.wavespace.models;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

// KOPIS 공연. 안내 문장(가격·시간·출연진)은 원문 그대로 보관
@Entity
@Getter
@NoArgsConstructor
@Table(name = "concerts")
public class Concert {

    // 제목에 이 말이 있으면 KOPIS 표시가 없어도 내한 공연. '내한'만으로는 '국내한정' 같은 말까지 걸림
    public static final List<String> FOREIGN_TOUR_TITLE_WORDS = List.of("내한공연", "내한 공연", "내한 단독", "내한콘서트",
            "내한 콘서트", "내한 투어", "내한 라이브");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 16)
    private String kopisId;

    @Column(nullable = false, length = 300)
    private String title;

    @Column(nullable = false, length = 32)
    private String genreName;

    @Column(nullable = false)
    private LocalDate startDate;

    @Column(nullable = false)
    private LocalDate endDate;

    @Column(nullable = false)
    private boolean openRun;

    // KOPIS visit 값(내한 공연). 상세에만 있어 상세를 받기 전에는 늘 false
    @Column(nullable = false)
    private boolean foreignTour;

    @Column(nullable = false)
    private boolean festival;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "venue_id")
    private ConcertVenue venue;

    @Column(nullable = false, length = 200)
    private String venueName;

    @Column(length = 32)
    private String area;

    // KOPIS 주소를 https로 바꾼 값. 자체 복사와 변형 금지
    @Column(length = 512)
    private String posterUrl;

    @Column(length = 1000)
    private String castText;

    @Column(length = 1000)
    private String crewText;

    @Column(length = 64)
    private String runtime;

    @Column(length = 64)
    private String ageLimit;

    @Column(length = 1000)
    private String priceText;

    @Column(length = 1000)
    private String scheduleText;

    @Column(length = 500)
    private String producerText;

    private LocalDateTime kopisUpdatedAt;

    private LocalDateTime detailFetchedAt;

    @ElementCollection
    @CollectionTable(name = "concert_ticket_links", joinColumns = @JoinColumn(name = "concert_id"))
    @OrderColumn(name = "position")
    private List<ConcertTicketLink> ticketLinks = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private CatalogStatus catalogStatus = CatalogStatus.ACTIVE;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(nullable = false)
    private LocalDateTime updatedAt = createdAt;

    public Concert(String kopisId, ConcertListing listing, LocalDateTime now) {
        this.kopisId = kopisId;
        this.createdAt = now;
        setListing(listing);
        this.updatedAt = now;
    }

    // 목록 값 반영. 요약이 달라졌으면 상세도 바뀌었을 수 있어 다시 받도록 표시
    public boolean updateListing(ConcertListing listing, LocalDateTime now) {
        boolean revived = catalogStatus == CatalogStatus.UNAVAILABLE;
        if (!revived && sameListing(listing)) {
            return false;
        }
        setListing(listing);
        if (revived) {
            catalogStatus = CatalogStatus.ACTIVE;
        }
        detailFetchedAt = null;
        updatedAt = now;
        return true;
    }

    // KOPIS가 수정됐다고 알려 준 공연. 목록 값이 같아도 상세를 다시 받음
    public void markDetailStale(LocalDateTime now) {
        if (detailFetchedAt != null) {
            detailFetchedAt = null;
            updatedAt = now;
        }
    }

    // 상세의 시설명은 "시설 (관)" 형태라 목록 시설명 대신 저장
    public void applyDetail(ConcertListing listing, ConcertVenue venue, ConcertDetails details, LocalDateTime now) {
        setListing(listing);
        this.venue = venue;
        this.castText = details.castText();
        this.crewText = details.crewText();
        this.runtime = details.runtime();
        this.ageLimit = details.ageLimit();
        this.priceText = details.priceText();
        this.scheduleText = details.scheduleText();
        this.producerText = details.producerText();
        this.foreignTour = details.foreignTour();
        this.festival = details.festival();
        this.kopisUpdatedAt = details.kopisUpdatedAt();
        this.ticketLinks.clear();
        this.ticketLinks.addAll(details.ticketLinks());
        if (catalogStatus == CatalogStatus.UNAVAILABLE) {
            catalogStatus = CatalogStatus.ACTIVE;
        }
        this.detailFetchedAt = now;
        this.updatedAt = now;
    }

    // 목록에는 있었지만 상세가 비어 온 공연. 다음 목록에 다시 나오면 되살림
    public void markDetailMissing(LocalDateTime now) {
        if (catalogStatus == CatalogStatus.ACTIVE) {
            catalogStatus = CatalogStatus.UNAVAILABLE;
        }
        this.detailFetchedAt = now;
        this.updatedAt = now;
    }

    // 상세를 아직 못 받은 공연은 제목으로 판단. 목록 조회 조건(ConcertQueryService)과 같은 규칙
    public boolean isForeignTour() {
        return foreignTour || FOREIGN_TOUR_TITLE_WORDS.stream().anyMatch(title::contains);
    }

    private boolean sameListing(ConcertListing listing) {
        return Objects.equals(title, listing.title())
                && Objects.equals(genreName, listing.genreName())
                && Objects.equals(startDate, listing.startDate())
                && Objects.equals(endDate, listing.endDate())
                && sameVenueName(listing.venueName())
                && Objects.equals(area, listing.area())
                && Objects.equals(posterUrl, listing.posterUrl())
                && openRun == listing.openRun();
    }

    // 상세를 받은 뒤에는 "시설 (관)"으로 저장돼 있어 목록의 시설명과 앞부분만 비교
    private boolean sameVenueName(String listedName) {
        return Objects.equals(venueName, listedName)
                || (venueName != null && listedName != null && venueName.startsWith(listedName + " ("));
    }

    private void setListing(ConcertListing listing) {
        this.title = listing.title();
        this.genreName = listing.genreName();
        this.startDate = listing.startDate();
        this.endDate = listing.endDate();
        this.venueName = listing.venueName();
        this.area = listing.area();
        this.posterUrl = listing.posterUrl();
        this.openRun = listing.openRun();
    }
}
