package io.github.haengguk.wavespace.models;

import java.time.LocalDateTime;
import java.util.List;

// KOPIS 공연 상세에만 있는 값. 안내 문장은 원문 그대로 두고 열 길이에 맞춰 자름
public record ConcertDetails(
        String castText,
        String crewText,
        String runtime,
        String ageLimit,
        String priceText,
        String scheduleText,
        String producerText,
        boolean foreignTour,
        boolean festival,
        LocalDateTime kopisUpdatedAt,
        List<ConcertTicketLink> ticketLinks) {

    public ConcertDetails {
        castText = Texts.limit(castText, 1000);
        crewText = Texts.limit(crewText, 1000);
        runtime = Texts.limit(runtime, 64);
        ageLimit = Texts.limit(ageLimit, 64);
        priceText = Texts.limit(priceText, 1000);
        scheduleText = Texts.limit(scheduleText, 1000);
        producerText = Texts.limit(producerText, 500);
        ticketLinks = ticketLinks == null ? List.of() : List.copyOf(ticketLinks);
    }
}
