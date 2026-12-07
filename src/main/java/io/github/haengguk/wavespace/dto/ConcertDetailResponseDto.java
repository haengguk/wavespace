package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ConcertStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// 안내 문장(출연진·가격·시간)은 KOPIS 원문. detailFetchedAt이 null이면 상세를 아직 받지 못한 공연
public record ConcertDetailResponseDto(
        String kopisId,
        String title,
        String genreName,
        LocalDate startDate,
        LocalDate endDate,
        ConcertStatus status,
        boolean openRun,
        boolean foreignTour,
        boolean festival,
        String posterUrl,
        String area,
        Venue venue,
        String castText,
        String crewText,
        String runtime,
        String ageLimit,
        String priceText,
        String scheduleText,
        String producerText,
        List<TicketLink> ticketLinks,
        List<ConcertArtistRefDto> artists,
        LocalDateTime kopisUpdatedAt,
        LocalDateTime detailFetchedAt,
        String attribution) {

    // 좌표와 주소는 시설 상세를 받은 뒤에만 채워짐
    public record Venue(String name, String address, BigDecimal latitude, BigDecimal longitude, String homepageUrl) {
    }

    public record TicketLink(String name, String url) {
    }
}
