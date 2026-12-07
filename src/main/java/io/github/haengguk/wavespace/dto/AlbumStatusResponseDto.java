package io.github.haengguk.wavespace.dto;

import java.time.LocalDate;

public record AlbumStatusResponseDto(
        boolean reviewed,
        ReviewResponseDto myReview,
        boolean listenLater,
        long listenCount,
        LocalDate lastListenedOn) {
}
