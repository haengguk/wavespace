package io.github.haengguk.wavespace.repositories;

import java.time.LocalDate;

// 한 사용자가 한 대상을 들은 횟수와 가장 최근 날짜. 기록이 없으면 count 0, 날짜 null
public record ListenStats(Long count, LocalDate lastListenedOn) {

    public static final ListenStats NONE = new ListenStats(0L, null);

    public long countOrZero() {
        return count == null ? 0 : count;
    }
}
