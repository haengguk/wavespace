package io.github.haengguk.wavespace.services.jobs;

import io.github.haengguk.wavespace.services.jobs.JobSchedules.JobSchedule;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.time.ZoneId;

import static org.assertj.core.api.Assertions.assertThat;

class JobSchedulesTests {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    @Test
    void 매일_정해진_시각은_사람이_읽는_문구와_다음_실행_시각으로_바뀐다() {
        JobSchedule schedule = JobSchedule.on("0 30 5 * * *", SEOUL);

        assertThat(schedule.label()).isEqualTo("매일 05:30");
        assertThat(schedule.nextRunAt(LocalDateTime.of(2026, 12, 3, 5, 0)))
                .isEqualTo(LocalDateTime.of(2026, 12, 3, 5, 30));
        assertThat(schedule.nextRunAt(LocalDateTime.of(2026, 12, 3, 5, 30)))
                .isEqualTo(LocalDateTime.of(2026, 12, 4, 5, 30));
    }

    @Test
    void 다른_시간대의_식은_한국_시각으로_옮긴다() {
        JobSchedule schedule = JobSchedule.on("0 0 4 * * *", ZoneId.of("UTC"));

        assertThat(schedule.nextRunAt(LocalDateTime.of(2026, 12, 3, 12, 0)))
                .isEqualTo(LocalDateTime.of(2026, 12, 3, 13, 0));
    }

    @Test
    void 요일_하나를_정한_식은_매주_문구로_바뀐다() {
        JobSchedule weekly = JobSchedule.on("0 30 3 * * SUN", SEOUL);

        assertThat(weekly.label()).isEqualTo("매주 일요일 03:30");
        // 2026-12-03은 목요일
        assertThat(weekly.nextRunAt(LocalDateTime.of(2026, 12, 3, 12, 0)))
                .isEqualTo(LocalDateTime.of(2026, 12, 6, 3, 30));
        assertThat(JobSchedule.on("0 0 4 * * 1", SEOUL).label()).isEqualTo("매주 월요일 04:00");
        assertThat(JobSchedule.on("0 0 4 * * MON-FRI", SEOUL).label()).isEqualTo("0 0 4 * * MON-FRI");
    }

    @Test
    void 매일이_아닌_식은_그대로_보이고_꺼진_작업은_다음_실행이_없다() {
        assertThat(JobSchedule.on("0 0 */6 * * *", SEOUL).label()).isEqualTo("0 0 */6 * * *");

        JobSchedule off = JobSchedule.of("0 0 4 * * *", SEOUL, "꺼짐");
        assertThat(off.enabled()).isFalse();
        assertThat(off.nextRunAt(LocalDateTime.of(2026, 12, 3, 0, 0))).isNull();
    }
}
