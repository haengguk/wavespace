package io.github.haengguk.wavespace.services;

import io.github.haengguk.wavespace.models.Job;
import io.github.haengguk.wavespace.models.JobTrigger;
import io.github.haengguk.wavespace.repositories.ExternalApiUsageRepository;
import io.github.haengguk.wavespace.repositories.JobRunRepository;
import io.github.haengguk.wavespace.repositories.UserDailyVisitRepository;
import io.github.haengguk.wavespace.services.jobs.JobOutcomes;
import io.github.haengguk.wavespace.services.jobs.JobRunRecorder;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;

// 03:40 메일 토큰 정리 뒤, 04:00 차트 동기화 앞. 공용 VM의 예약 작업 시각과 겹치지 않는 자리
@Slf4j
@Component
public class StatsRetentionJob {

    private final UserDailyVisitRepository visitRepository;
    private final JobRunRepository jobRunRepository;
    private final ExternalApiUsageRepository usageRepository;
    private final YoutubeService youtubeService;
    private final JobRunRecorder recorder;
    private final Clock clock;
    private final int visitRetentionMonths;
    private final int jobRunRetentionDays;
    private final int externalUsageRetentionDays;

    public StatsRetentionJob(
            UserDailyVisitRepository visitRepository,
            JobRunRepository jobRunRepository,
            ExternalApiUsageRepository usageRepository,
            YoutubeService youtubeService,
            JobRunRecorder recorder,
            Clock clock,
            @Value("${app.admin.visit-retention-months:6}") int visitRetentionMonths,
            @Value("${app.admin.job-run-retention-days:180}") int jobRunRetentionDays,
            @Value("${app.admin.external-usage-retention-days:90}") int externalUsageRetentionDays) {
        if (visitRetentionMonths < 1) {
            throw new IllegalArgumentException("app.admin.visit-retention-months는 1 이상이어야 합니다.");
        }
        if (jobRunRetentionDays < 1) {
            throw new IllegalArgumentException("app.admin.job-run-retention-days는 1 이상이어야 합니다.");
        }
        if (externalUsageRetentionDays < 14) {
            throw new IllegalArgumentException("app.admin.external-usage-retention-days는 작업 화면의 14일 막대 이상이어야 합니다.");
        }
        this.visitRepository = visitRepository;
        this.jobRunRepository = jobRunRepository;
        this.usageRepository = usageRepository;
        this.youtubeService = youtubeService;
        this.recorder = recorder;
        this.clock = clock;
        this.visitRetentionMonths = visitRetentionMonths;
        this.jobRunRetentionDays = jobRunRetentionDays;
        this.externalUsageRetentionDays = externalUsageRetentionDays;
    }

    @Scheduled(cron = "${app.admin.retention-cron:0 50 3 * * *}", zone = "Asia/Seoul")
    public void purge() {
        recorder.run(Job.STATS_RETENTION, JobTrigger.SCHEDULE, null, () -> {
            int visits = purgeVisits();
            int runs = purgeJobRuns();
            int usage = purgeExternalUsage();
            int videos = youtubeService.purgeExpired();
            log.info("보관 기간이 지난 방문 기록 {}건, 작업 실행 기록 {}건, 외부 API 사용 기록 {}건, 영상 검색 결과 {}건 정리",
                    visits, runs, usage, videos);
            return JobOutcomes.cleanup("방문 기록 %d건, 작업 실행 기록 %d건, 외부 API 사용 기록 %d건, 영상 검색 결과 %d건 정리"
                    .formatted(visits, runs, usage, videos),
                    Map.of("visits", visits, "jobRuns", runs, "externalUsage", usage, "youtubeVideos", videos));
        });
    }

    // 기준일 당일은 남김. 6개월이면 회원 방문 달력(26주)과 90일 통계의 비교 기간이 모두 남는 최소치
    int purgeVisits() {
        LocalDate cutoff = LocalDate.now(clock).minusMonths(visitRetentionMonths);
        return visitRepository.deleteBefore(cutoff);
    }

    // 지금 실행 중인 이 정리 작업의 행은 방금 시작해 기준보다 새로움
    int purgeJobRuns() {
        LocalDateTime cutoff = LocalDateTime.now(clock).minusDays(jobRunRetentionDays);
        return jobRunRepository.deleteStartedBefore(cutoff);
    }

    // 기준일 당일은 남김. 한 행이 하루·API 하나라 90일이면 API당 90행
    int purgeExternalUsage() {
        return usageRepository.deleteBefore(LocalDate.now(clock).minusDays(externalUsageRetentionDays));
    }
}
