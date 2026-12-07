package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.ConcertStatus;

import java.time.LocalDate;
import java.util.List;

public record ConcertSummaryResponseDto(
        String kopisId,
        String title,
        LocalDate startDate,
        LocalDate endDate,
        ConcertStatus status,
        String venueName,
        String area,
        String posterUrl,
        boolean openRun,
        boolean foreignTour,
        boolean festival,
        List<ConcertArtistRefDto> artists) {
}
