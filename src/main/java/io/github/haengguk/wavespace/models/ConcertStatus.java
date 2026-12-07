package io.github.haengguk.wavespace.models;

import java.time.LocalDate;

// 저장하지 않고 조회 시각 기준으로 계산하는 공연 상태
public enum ConcertStatus {
    UPCOMING,
    ONGOING,
    PAST;

    public static ConcertStatus of(LocalDate startDate, LocalDate endDate, LocalDate today) {
        if (startDate.isAfter(today)) {
            return UPCOMING;
        }
        return endDate.isBefore(today) ? PAST : ONGOING;
    }
}
