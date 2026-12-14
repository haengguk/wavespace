package io.github.haengguk.wavespace.dto;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobGroup;
import io.github.haengguk.wavespace.models.JobRunStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record AdminJobListResponseDto(List<JobItem> jobs, External external) {

    // manual은 수동 실행 대상(외부 데이터 작업)만. lastRun은 끝난 실행 중 마지막.
    // recentRuns는 끝난 실행의 최근 20회(오래된 것부터), runs30d는 최근 30일에 시작한 실행의 결과별 횟수
    public record JobItem(Job job, String label, JobGroup group, String schedule, LocalDateTime nextRunAt,
            boolean enabled, Manual manual, AdminJobRunDto running, AdminJobRunDto lastRun,
            LocalDateTime lastSuccessAt, int consecutiveFailures, List<Gauge> gauges, List<RecentRun> recentRuns,
            RunCounts runs30d) {
    }

    // 걸린 시간은 초. 끝 시각이 없으면 null
    public record RecentRun(JobRunStatus status, Long durationSeconds) {
    }

    public record RunCounts(long succeeded, long partial, long failed, long skipped) {
    }

    // availableAt은 30분 제한에 걸렸을 때 다시 실행할 수 있는 시각
    public record Manual(boolean allowed, String reason, LocalDateTime availableAt) {
    }

    // value는 숫자·날짜·시각 중 하나. 기록이 없으면 null
    public record Gauge(String label, Object value, String hint) {
    }

    public record External(SetlistFm setlistFm) {
    }

    // recentDays는 오늘까지 14일, 오래된 날부터. 기록 없는 날은 0
    public record SetlistFm(boolean configured, int usedToday, int dailyLimit, LocalDateTime pausedUntil,
            List<UsageDay> recentDays) {
    }

    // blocked는 일일 예산·호출 정지에 걸려 보내지 않은 호출
    public record UsageDay(LocalDate date, long calls, long blocked) {
    }
}
