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
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "chart_entries", uniqueConstraints = @UniqueConstraint(
        name = "uk_chart_entries_position", columnNames = {"country", "chart_type", "rank"}))
public class ChartEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 2)
    private String country;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ChartType chartType;

    @Column(name = "rank", nullable = false)
    private int rank;

    // 곡 차트 항목만 곡을 가리킨다.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "song_id")
    private Song song;

    // 앨범 차트 항목은 앨범 엔티티가 없어 표시에 필요한 값을 그대로 둔다.
    private Long itunesCollectionId;
    private String title;
    private String artistName;
    private String imageUrl;
    @Column(length = 512)
    private String storeUrl;

    // 피드가 알려 준 갱신 시각
    @Column(nullable = false)
    private LocalDateTime fetchedAt;
}
