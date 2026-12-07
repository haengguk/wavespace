package io.github.haengguk.wavespace.models;

import java.time.LocalDate;

// KOPIS 목록과 상세에 공통으로 오는 공연 요약. 열 길이에 맞춰 자르고, 주소는 잘리면 깨지므로 버림
public record ConcertListing(
        String title,
        String genreName,
        LocalDate startDate,
        LocalDate endDate,
        String venueName,
        String area,
        String posterUrl,
        boolean openRun) {

    public ConcertListing {
        title = Texts.limit(title, 300);
        genreName = genreName == null ? "" : Texts.limit(genreName, 32);
        venueName = Texts.limit(venueName, 200);
        area = Texts.limit(area, 32);
        posterUrl = posterUrl == null || posterUrl.length() > 512 ? null : posterUrl;
    }
}
