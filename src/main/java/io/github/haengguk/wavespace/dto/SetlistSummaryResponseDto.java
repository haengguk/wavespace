package io.github.haengguk.wavespace.dto;

import java.time.LocalDate;

// 곡명·공연장·투어 이름은 setlist.fm 원문 그대로. url은 출처 표기용 링크
public record SetlistSummaryResponseDto(
        String id,
        LocalDate eventDate,
        String venueName,
        String cityName,
        String countryCode,
        String tourName,
        int songCount,
        String url) {
}
